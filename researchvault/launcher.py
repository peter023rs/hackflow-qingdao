"""Native setup and startup for the workspaces and Protocol Zero."""

import argparse
import base64
import hashlib
import http.client
import json
import os
import platform
import shutil
import socket
import subprocess
import sys
import tarfile
import tempfile
import time
import webbrowser
import zipfile
from contextlib import ExitStack, contextmanager
from pathlib import Path

from .spark import MODEL, PORT

HOME = Path.home()
STORE = (
    Path(os.environ.get("RV_MODEL_DIR", HOME / "Models" / "Spark-X2.6-4B")).expanduser().resolve()
)
WEIGHTS = "Spark-X2.6-4B-Q4_K_M.gguf"
MODEL_SHA = "91cb2811aebb47ac916aa619d27d4cdd7f4143106b7917accb8ead4cd7f5cbd9"
SOURCES = [
    f"https://modelscope.cn/models/XHToken/Spark-X2.6-4B-GGUF/resolve/master/{WEIGHTS}",
    f"https://huggingface.co/XHToken/Spark-X2.6-4B-GGUF/resolve/main/{WEIGHTS}",
]
BUILD = "b13435"
RUNTIMES = {
    "darwin-arm64": (
        "macos-arm64.tar.gz",
        "b8fc9481304339d3cc5f65765c15a586ac23685a889e7f1c0d72a2e3218240b4",
    ),
    "win32-x64": (
        "win-cpu-x64.zip",
        "370cb8d2d0c1735a5fb83eec6d4a6916f39566b9fbb864baee9f0d409b47189c",
    ),
    "win32-arm64": (
        "win-cpu-arm64.zip",
        "0d8731086664c9c93d9008b5652a0c817513252336f4433da2f58c6c3a4d548c",
    ),
}
# Official @openai/codex platform packages include the native CLI and its helper binaries.
CODEX_VERSION = "0.177.4"
CODEX_INTEGRITY = {
    "darwin-arm64": "3oTLmYi96o82dAFaxdxj0k1csY1Jw4if54aIrYUB1rE5UWNPv/mLzCQW9R4HjsVkuAOn4PUltYc41IJMDBh/9Q==",
    "darwin-x64": "bOV0V5q7fUYrZngA2WTbhifGigA1OR4ihub5oBkiokG8uBtoeBoZm7cg4icYQPhqpcB/tuR2doKMa9xZKSFpuQ==",
    "win32-arm64": "c4edkyME8PO+dq1lz5W9KsEqjcnGG3YpOS/lHKqgw0G9N9YMiRkAxHGlXVcA8xpVyl1rO3hYeLrN4vDWHNdAhg==",
    "win32-x64": "DYswDG//5F6E1/a5g16ymZV5lx5/zdhiY0tIMGqj2mYOD2/LO3/ymubqjP/HFdMfYv3Lx30mYrz8Fx/YscL+dg==",
}
HOST = "127.0.0.1"
APP_PORT = 8765
CITATION_PORT = 8766
GAME_PORT = 8767
SCIENTIFIC_PORT = 8768
JUDGE_PORT = 8769
GAME = Path(__file__).resolve().parents[1] / "game"


def target():
    arch = {"aarch64": "arm64", "arm64": "arm64", "x86_64": "x64", "amd64": "x64"}.get(
        platform.machine().lower()
    )
    name = f"{sys.platform}-{arch}"
    if name not in CODEX_INTEGRITY:
        raise RuntimeError("Use a 64-bit Mac or Windows laptop.")
    return name


def verify(path, digest):
    with path.open("rb") as source:
        actual = hashlib.file_digest(
            source, "sha256" if len(digest) == 64 else "sha512"
        ).hexdigest()
    return actual == digest


def download(urls, path, digest):
    """Resume large assets and publish them only after the checksum matches."""
    part = path.with_suffix(path.suffix + ".part")
    if path.exists():
        print(f"Checking {path.name}...", flush=True)
        if verify(path, digest):
            return
        raise RuntimeError(f"Checksum mismatch. Move {path} aside and rerun setup.")
    for url in urls:
        print(f"Downloading {path.name} from {url.split('/')[2]}...", flush=True)
        for attempt in range(3):
            result = subprocess.run(
                [
                    "curl.exe" if os.name == "nt" else "curl",
                    "--fail",
                    "--location",
                    "--proto",
                    "=https",
                    "--proto-redir",
                    "=https",
                    "--silent" if os.environ.get("CI") else "--progress-bar",
                    "--show-error",
                    "--connect-timeout",
                    "20",
                    "--speed-limit",
                    "1024",
                    "--speed-time",
                    "60",
                    "--continue-at",
                    "-",
                    "--output",
                    str(part),
                    url,
                ],
                check=False,
            )
            if result.returncode == 0 or (part.exists() and result.returncode in (22, 33, 36)):
                if part.exists() and verify(part, digest):
                    part.replace(path)
                    return
                if result.returncode == 22:
                    break
                part.unlink(missing_ok=True)
                if not result.returncode:
                    print("Checksum mismatch. Trying the next source.")
                    break
            time.sleep(attempt + 1)
    raise RuntimeError(
        f"Could not download {path.name}. Check your connection and rerun setup to resume."
    )


def install_archive(url, digest, folder, entry):
    with tempfile.TemporaryDirectory(dir=STORE) as tmp:
        tmp = Path(tmp)
        archive = tmp / url.rsplit("/", 1)[-1]
        download([url], archive, digest)
        unpack = tmp / "unpacked"
        if archive.suffix == ".zip":
            with zipfile.ZipFile(archive) as z:
                z.extractall(unpack)
        else:
            with tarfile.open(archive) as tar:
                tar.extractall(unpack, filter="data")
        matches = list(unpack.rglob(entry))
        if len(matches) != 1:
            raise RuntimeError(f"Expected one {entry} in {archive.name}")
        src = matches[0].parent
        if entry.startswith("codex"):
            src = src.parent  # Keep the adjacent resources, sandbox helpers and package manifest.
        if folder.exists():
            raise RuntimeError(f"Incomplete install. Move {folder} aside and rerun setup.")
        src.rename(folder)


def runtime(system, install=False):
    if system == "darwin-x64":
        binary = shutil.which("llama-server")
        if not binary and install and shutil.which("brew"):
            subprocess.run(["brew", "install", "llama.cpp"], check=True)
            binary = shutil.which("llama-server")
        if not binary:
            raise RuntimeError("Intel Mac: install Homebrew and run brew install llama.cpp first.")
        return Path(binary)
    suffix, digest = RUNTIMES[system]
    folder = STORE / f"llama-{BUILD}"
    name = "llama-server.exe" if system.startswith("win32") else "llama-server"
    if install and not (folder / name).is_file():
        url = f"https://github.com/ggml-org/llama.cpp/releases/download/{BUILD}/llama-{BUILD}-bin-{suffix}"
        install_archive(url, digest, folder, name)
    return folder / name


def cloud_setup(system, login):
    windows = system.startswith("win32")
    binary = "codex.exe" if windows else "codex"
    folder = STORE / f"codex-{CODEX_VERSION}-{system}"
    if login and not (folder / "bin" / binary).is_file() and not shutil.which(binary):
        url = f"https://registry.npmjs.org/@openai/codex/-/codex-{CODEX_VERSION}-{system}.tgz"
        install_archive(url, base64.b64decode(CODEX_INTEGRITY[system]).hex(), folder, binary)
    if (folder / "bin" / binary).is_file():
        os.environ["PATH"] = os.pathsep.join(
            (str(folder / "bin"), str(folder / "codex-path"), os.environ["PATH"])
        )
    cli = shutil.which(binary)
    if cli:
        status = subprocess.run([cli, "login", "status"], capture_output=True, check=False)
        if status.returncode == 0:
            print("Codex is signed in. Cloud edits still require approval.", flush=True)
            return
        if login:
            subprocess.run([cli, "login"], check=True)
            return
    print(
        "Local mode available. For optional OpenAI edits, run setup with --cloud and sign in.",
        flush=True,
    )


def setup(system, login, semantic=False, rag=False):
    STORE.mkdir(parents=True, exist_ok=True)
    server = runtime(system, install=True)
    subprocess.run([str(server), "--version"], check=True)
    sources = SOURCES[::-1] if os.getenv("RV_MODEL_SOURCE") == "huggingface" else SOURCES
    download(sources, STORE / WEIGHTS, MODEL_SHA)
    print(f"Verified Spark X2.6-4B in {STORE}", flush=True)
    if semantic:
        subprocess.run([sys.executable, "-m", "researchvault.citations.vectors"], check=True)
    if rag:
        subprocess.run([sys.executable, "-m", "researchvault.citations.bge"], check=True)
    cloud_setup(system, login)
    print("Ready. Run start.cmd on Windows or start.command on Mac.")


def get(port, path):
    conn = http.client.HTTPConnection(HOST, port, timeout=2)
    try:
        conn.request("GET", path)
        response = conn.getresponse()
        if response.status != 200:
            return b""
        return response.read(100000)
    finally:
        conn.close()


def ready(port, *, game=False):
    try:
        if port == SCIENTIFIC_PORT:
            return json.loads(get(port, "/health")) == {
                "service": "researchvault-scientific",
                "version": "1",
                "backend": str(PORT),
                "ready": True,
                "planning": "mock",
            }
        if port == GAME_PORT:
            return b"ResearchVault | Protocol Zero" in get(port, "/")
        if port == JUDGE_PORT:
            features = json.loads(get(port, "/example"))
            return features.get("judge") is True and bool(features.get("collection"))
        if port == CITATION_PORT:
            if game:
                return (
                    b"<title>ResearchVault" in get(port, "/")
                    and b"row.correction" in get(port, "/review.js")
                    and "names" in json.loads(get(port, "/example"))
                )
            features = json.loads(get(port, "/example"))
            return (
                b'id="ask"' in get(port, "/")
                and features.get("search") is True
                and features.get("chinese") is True
            )
        if port == APP_PORT:
            page = get(port, "/")
            if game:
                return (
                    b"<title>ResearchVault" in page
                    and b'id="masked"' in page
                    and b"cloud-preview" in get(port, "/app.js")
                )
            return (
                b"<title>ResearchVault" in page
                and b'id="masked"' in page
                and b'id="notes"' in get(port, "/cohort.html")
            )
        return json.loads(get(port, "/health"))["status"] == "ok" and any(
            row["id"] == MODEL for row in json.loads(get(port, "/v1/models"))["data"]
        )
    except (OSError, http.client.HTTPException, ValueError, KeyError, TypeError):
        return False


@contextmanager
def service(port, command, *, game=False):
    with socket.socket() as check:
        check.settimeout(1)
        occupied = check.connect_ex((HOST, port)) == 0
    if occupied:
        # The game uses note masking and PDF review, including on installations
        # that predate cohort analysis and saved-library search.
        if not (ready(port, game=True) if game else ready(port)):
            raise RuntimeError(
                f"Port {port} is occupied by an unexpected service or an older version. Stop it and retry."
            )
        print(f"Reusing the running service on {port}.", flush=True)
        yield None
        return
    print(f"Starting {Path(command[0]).name} on {HOST}:{port}...", flush=True)
    child = subprocess.Popen(command)
    try:
        deadline = time.monotonic() + 150
        while not ready(port):
            if child.poll() is not None or time.monotonic() >= deadline:
                raise RuntimeError(f"Service on {port} failed to start. Check the output above.")
            time.sleep(0.5)
        yield child
    finally:
        if child.poll() is None:
            child.terminate()
            try:
                child.wait(timeout=8)
            except subprocess.TimeoutExpired:
                child.kill()
                child.wait()


def build_game():
    npm = shutil.which("npm")
    if not npm:
        raise RuntimeError("Install Node.js 22.12+ with npm to build Protocol Zero.")
    lock = GAME / "package-lock.json"
    installed = GAME / "node_modules" / ".package-lock.json"
    if not installed.exists() or lock.stat().st_mtime > installed.stat().st_mtime:
        subprocess.run([npm, "ci"], cwd=GAME, check=True)
    subprocess.run([npm, "run", "build"], cwd=GAME, check=True)


def unreal_editor(system):
    """Use the same editor target from Finder, Terminal and the level editor."""
    if system != "darwin-arm64":
        raise RuntimeError("The native venue launcher needs an Apple silicon Mac. Use --game here.")
    root = Path(os.environ.get("UE_ROOT", "/Users/Shared/Epic Games/UE_5.9")).expanduser()
    build = root / "Engine/Build/BatchFiles/Mac/Build.sh"
    editor = root / "Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor"
    project = GAME.parent / "unreal/HackFlows.uproject"
    if not (build.is_file() and editor.is_file() and project.is_file()):
        raise RuntimeError("Install Unreal 5.9 or set UE_ROOT to its installation directory.")
    subprocess.run(
        [
            str(build),
            "HackFlowsEditor",
            "Mac",
            "Development",
            f"-Project={project}",
            "-NoHotReloadFromIDE",
            "-WaitMutex",
        ],
        check=True,
    )
    return [str(editor), str(project), "-game", "-windowed", "-ResX=1440", "-ResY=900", "-NoSplash"]


def start(
    system,
    no_browser,
    check,
    cpu,
    citations=False,
    game=False,
    unreal=False,
    scientific=False,
    judge=False,
):
    if unreal:
        game = True
        native = unreal_editor(system)
    server = runtime(system)
    if not server.is_file() or not (STORE / WEIGHTS).is_file():
        raise RuntimeError("Missing Spark or llama-server. Run setup first.")
    if not (citations or scientific or judge):
        cloud_setup(system, False)
    workspaces = [(APP_PORT, "researchvault.app"), (CITATION_PORT, "researchvault.citations")]
    if judge or game:
        from .citations.collection import write_import

        print(f"AStudio public MCP config: {write_import()}", flush=True)
        if judge:
            workspaces = []
        workspaces.append((JUDGE_PORT, "researchvault.citations"))
        if game:
            build_game()
            workspaces.append((GAME_PORT, "researchvault.game"))
    else:
        workspaces = [workspaces[1 if citations else 0]]
    port = workspaces[-1][0]
    url = f"http://{HOST}:{port}/"
    with ExitStack() as stack:
        model = stack.enter_context(
            service(
                PORT,
                [
                    str(server),
                    "-m",
                    str(STORE / WEIGHTS),
                    "--alias",
                    MODEL,
                    "--host",
                    HOST,
                    "--port",
                    str(PORT),
                    "--offline",
                    "--jinja",
                    "--reasoning-format",
                    "deepseek",
                    "--ctx-size",
                    "8192",
                    "--parallel",
                    "1",
                    "--no-webui",
                    *(["--device", "none"] if cpu else []),
                ],
            )
        )
        if scientific:
            from rv_visual.server import main as run_scientific

            args = ["--backend", str(PORT)]
            if check:
                args.extend(["--check", "--port", "0"])
            if no_browser:
                args.append("--no-browser")
            return run_scientific(args)
        processes = [model]
        if game:
            processes.append(
                stack.enter_context(
                    service(
                        SCIENTIFIC_PORT,
                        [
                            sys.executable,
                            "-m",
                            "rv_visual.server",
                            "--backend",
                            str(PORT),
                            "--no-browser",
                        ],
                    )
                )
            )
        for web_port, module in workspaces:
            command = [sys.executable, "-m", module]
            if web_port == JUDGE_PORT:
                command.append("--judge")
            processes.append(stack.enter_context(service(web_port, command, game=game)))
        entry = url + "venue.html" if game else url
        print("ResearchVault is ready at " + entry, flush=True)
        if check and game:
            import httpx

            origin = url.rstrip("/")
            try:
                with httpx.Client(
                    base_url=url,
                    headers={"origin": origin, "x-rv": "local"},
                    trust_env=False,
                    timeout=185,
                ) as client:
                    scan_result = client.post("/mission/scan", json={}).raise_for_status().json()
                    audit = client.post("/mission/audit", json={}).raise_for_status().json()
            except httpx.HTTPError as exc:
                raise RuntimeError("Game check failed. Check the workspaces and Spark.") from exc
            if not scan_result.get("matches") or not audit["rows"][1].get("correction"):
                raise RuntimeError("Spark did not complete the mission. Check the results in game.")
            print(
                f"Found {len(scan_result['matches'])} suggestions and checked {len(audit['rows'])} claims."
            )
            return
        if check and judge:
            import httpx

            from .citations.collection import CHALLENGE

            origin = url.rstrip("/")
            name, claim = CHALLENGE["file"], CHALLENGE["claim"]
            with httpx.Client(
                base_url=url,
                headers={"origin": origin, "x-rv": "local"},
                trust_env=False,
                timeout=185,
            ) as client:
                pdf = client.post("/api/public", data={"name": name}).raise_for_status()
                result = client.post(
                    "/api/review",
                    data={"text": claim},
                    files={"papers": (name, pdf.content, "application/pdf")},
                )
                events = [json.loads(line) for line in result.raise_for_status().iter_lines()]
            row = next((e["row"] for e in events if "row" in e), None)
            if not (
                events
                and events[-1].get("done")
                and row
                and row["finding"] == "Contradictory evidence"
                and any("28.4" in e["quote"] for e in row["evidence"])
            ):
                raise RuntimeError(
                    "Public paper check failed. Inspect the claim in the judge view."
                )
            print("Public paper check passed. Spark found the conflicting BLEU score.")
            return
        if check and citations:
            from .citations.audit import extract_answer
            from .citations.bridge import example_library

            library = example_library()
            question = "How much rainfall did green roofs retain during small storms?"
            if not extract_answer(question, library.search(question)):
                raise RuntimeError("Could not verify an excerpt in the citation example.")
            print(f"Found an exact quotation using {library.retrieval}.")
            return
        if check:
            from .spark import scan

            print(
                f"Spark returned a valid response ({len(scan('Maya Chen (record DEMO-481) visited Cedar Clinic on 8 March 2026.'))} suggestions)."
            )
            return
        if unreal:
            print("Opening the native Qingdao venue.", flush=True)
            subprocess.run(native, check=True)
            return
        if not no_browser:
            webbrowser.open(entry)
        children = [p for p in processes if p is not None]
        if children:
            print("Leave this window open. Press Ctrl+C to stop services started here.", flush=True)
        while children:
            if any(p.poll() is not None for p in children):
                raise RuntimeError("A service stopped unexpectedly.")
            time.sleep(1)


def main():
    parser = argparse.ArgumentParser()
    commands = parser.add_subparsers(dest="command", required=True)
    install = commands.add_parser("setup")
    install.add_argument(
        "--semantic", action="store_true", help="Install MiniLM for offline PDF search"
    )
    install.add_argument(
        "--rag", action="store_true", help="Install BGE and Chroma for Chinese PDF search"
    )
    install.add_argument("--cloud", action="store_true", help="Install Codex if needed and sign in")
    run = commands.add_parser("start")
    workspace = run.add_mutually_exclusive_group()
    workspace.add_argument(
        "--game",
        action="store_true",
        help="Open the LocalMind venue, Protocol Zero and all three workspaces",
    )
    workspace.add_argument(
        "--unreal", action="store_true", help="Run the native HackFlows venue on Apple silicon"
    )
    workspace.add_argument(
        "--citations", action="store_true", help="Open citation review instead of note masking"
    )
    workspace.add_argument(
        "--scientific", action="store_true", help="Open scientific analysis with local Spark"
    )
    workspace.add_argument(
        "--judge", action="store_true", help="Show a public paper with saved libraries hidden"
    )
    run.add_argument("--no-browser", action="store_true")
    run.add_argument(
        "--cpu", action="store_true", help="Disable GPU offloading when starting llama-server"
    )
    run.add_argument("--check", action="store_true", help="Test an inference and exit")
    args = parser.parse_args()
    try:
        if args.command == "setup":
            setup(target(), args.cloud, args.semantic, args.rag)
        else:
            start(
                target(),
                args.no_browser,
                args.check,
                args.cpu,
                args.citations,
                args.game,
                unreal=args.unreal,
                scientific=args.scientific,
                judge=args.judge,
            )
    except KeyboardInterrupt:
        sys.exit("Stopped.")
    except (
        OSError,
        RuntimeError,
        ValueError,
        subprocess.CalledProcessError,
        zipfile.BadZipFile,
        tarfile.TarError,
    ) as exc:
        sys.exit(f"ResearchVault: {exc}")


if __name__ == "__main__":
    main()
