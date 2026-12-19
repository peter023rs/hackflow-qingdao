"""Exercise setup and lifecycle decisions without downloading model files."""

import hashlib
import subprocess
from contextlib import nullcontext
from unittest.mock import Mock

import pytest

from researchvault import launcher


def test_scientific_check_shares_spark(tmp_path, monkeypatch):
    from rv_visual import server

    weights = tmp_path / launcher.WEIGHTS
    weights.touch()
    monkeypatch.setattr(launcher, "STORE", tmp_path)
    monkeypatch.setattr(launcher, "runtime", lambda system: weights)
    service = Mock(return_value=nullcontext(None))
    monkeypatch.setattr(launcher, "service", service)
    workspace = Mock()
    monkeypatch.setattr(server, "main", workspace)
    launcher.start("Windows", True, True, False, scientific=True)
    service.assert_called_once()
    assert service.call_args.args[0] == launcher.PORT
    workspace.assert_called_once_with(["--backend", "18088", "--check", "--port", "0", "--no-browser"])


def test_resume_download_and_reuse_verified_file(tmp_path, monkeypatch):
    asset = tmp_path / "model.gguf"
    part = tmp_path / "model.gguf.part"
    part.write_bytes(b"GG")
    digest = hashlib.sha256(b"GGUF").hexdigest()

    def resume(args, *, check):
        assert args[args.index("--continue-at") + 1] == "-"
        assert args[args.index("--output") + 1] == str(part)
        with part.open("ab") as f:
            f.write(b"UF")
        return subprocess.CompletedProcess(args, 0)

    run = Mock(side_effect=resume)
    monkeypatch.setattr(launcher.subprocess, "run", run)
    for _ in range(2):
        launcher.download(["https://example.invalid/model"], asset, digest)
        assert asset.read_bytes() == b"GGUF"
        assert not part.exists()
    run.assert_called_once()


def test_checksum_mismatch_keeps_existing_model(tmp_path):
    model = tmp_path / "model.gguf"
    model.write_bytes(b"some other file")
    with pytest.raises(RuntimeError, match="Checksum mismatch"):
        launcher.download([], model, "0" * 64)
    assert model.read_bytes() == b"some other file"


def test_bad_archive_never_published(tmp_path, monkeypatch):
    model = tmp_path / "model.gguf"

    def bad_download(*args, **kwargs):
        (tmp_path / "model.gguf.part").write_bytes(b"not a model")
        return subprocess.CompletedProcess(args, 0)

    monkeypatch.setattr(launcher.subprocess, "run", bad_download)
    with pytest.raises(RuntimeError, match="Could not download"):
        launcher.download(["https://example.invalid/model"], model, "0" * 64)
    assert not model.exists()


@pytest.mark.parametrize(
    ("system", "machine", "expected"),
    [
        ("darwin", "arm64", "darwin-arm64"),
        ("darwin", "x86_64", "darwin-x64"),
        ("win32", "AMD64", "win32-x64"),
        ("win32", "ARM64", "win32-arm64"),
    ],
)
def test_platform(system, machine, expected, monkeypatch):
    monkeypatch.setattr(launcher.sys, "platform", system)
    monkeypatch.setattr(launcher.platform, "machine", lambda: machine)
    assert launcher.target() == expected


def test_existing_server_is_never_stopped(monkeypatch):
    probe = Mock()
    probe.connect_ex.return_value = 0
    monkeypatch.setattr(launcher.socket, "socket", lambda: nullcontext(probe))
    monkeypatch.setattr(launcher, "ready", lambda _: True)
    with launcher.service(18088, ["unused"]) as proc:
        assert proc is None
    monkeypatch.setattr(launcher, "ready", lambda _: False)
    with (
        pytest.raises(RuntimeError, match="unexpected service"),
        launcher.service(18088, ["unused"]),
    ):
        pytest.fail("An occupied port must not be used")


def test_new_workspaces_reject_old_backends(monkeypatch):
    pages = {
        "/": b'<title>ResearchVault</title><input id="masked"><button id="ask">',
        "/example": b'{"styles":[]}',
        "/cohort.html": b"",
    }
    monkeypatch.setattr(launcher, "get", lambda port, path: pages[path])
    assert not launcher.ready(launcher.CITATION_PORT)
    assert not launcher.ready(launcher.APP_PORT)
    pages["/example"] = b'{"search":true}'
    assert not launcher.ready(launcher.CITATION_PORT)
    pages["/example"] = b'{"search":true,"chinese":true}'
    pages["/cohort.html"] = b'<textarea id="notes">'
    assert launcher.ready(launcher.CITATION_PORT)
    assert launcher.ready(launcher.APP_PORT)


def test_unreal_build_uses_configured_engine_and_project(tmp_path, monkeypatch):
    engine = tmp_path / "Epic Games" / "UE_5.9"
    editor = engine / "Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor"
    build = engine / "Engine/Build/BatchFiles/Mac/Build.sh"
    for file in (build, editor):
        file.parent.mkdir(parents=True)
        file.touch()
    run = Mock()
    monkeypatch.setattr(launcher.subprocess, "run", run)
    monkeypatch.setenv("UE_ROOT", str(engine))
    command = launcher.unreal_editor("darwin-arm64")
    project = launcher.GAME.parent / "unreal/HackFlows.uproject"
    assert command[:3] == [str(editor), str(project), "-game"]
    assert run.call_args.args[0][:5] == [
        str(build),
        "HackFlowsEditor",
        "Mac",
        "Development",
        f"-Project={project}",
    ]
    assert run.call_args.kwargs["check"]


def test_unreal_without_editor_explains_browser_fallback(tmp_path, monkeypatch):
    monkeypatch.setenv("UE_ROOT", str(tmp_path))
    with pytest.raises(RuntimeError, match="UE_ROOT"):
        launcher.unreal_editor("darwin-arm64")
    with pytest.raises(RuntimeError, match="--game"):
        launcher.unreal_editor("win32-x64")


def test_game_requires_a_matching_science_workspace(monkeypatch):
    import json

    health = {
        "service": "researchvault-scientific",
        "version": "1",
        "backend": "18088",
        "ready": True,
        "planning": "mock",
    }
    monkeypatch.setattr(launcher, "get", lambda port, path: json.dumps(health).encode())
    assert launcher.ready(launcher.SCIENTIFIC_PORT, game=True)
    health["backend"] = "rules"
    assert not launcher.ready(launcher.SCIENTIFIC_PORT, game=True)
    health.update(backend="18088", planning="https")
    assert not launcher.ready(launcher.SCIENTIFIC_PORT, game=True)
