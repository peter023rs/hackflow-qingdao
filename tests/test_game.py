"""Exercise the playable case and the real approval broker without a cloud account."""

import json

import httpx
import pytest
from starlette.testclient import TestClient

from researchvault import app, cloud, game, launcher
from researchvault.citations.server import prepare

HEADERS = {"origin": game.ORIGIN, "x-rv": "local"}
PRIVATE = [m["text"] for m in game.CASE["identifiers"]]


@pytest.fixture
def client():
    with TestClient(game.app, base_url=game.ORIGIN, headers=HEADERS) as c:
        yield c


def test_only_same_origin_case_requests(client):
    for change in [{"origin": app.ORIGIN}, {"x-rv": ""}]:
        response = client.post("/mission/scan", json={"replay": True}, headers=change)
        assert response.status_code == 403
    for selected in [PRIVATE[1:], PRIVATE + ["less fatigue"]]:
        res = client.post("/mission/prepare", json={"selected": selected})
        assert res.status_code == 400
    assert client.post("/mission/unlock", json={}).status_code == 400


def test_replay_matches_the_real_sources(client, monkeypatch):
    async def offline(*args, **kwargs):
        pytest.fail("Recorded checks must not contact the workspaces")

    monkeypatch.setattr(game, "workspace", offline)
    scan = client.post("/mission/scan", json={"replay": True}).json()
    assert scan["matches"] == game.CASE["identifiers"]
    copy = client.post("/mission/prepare", json={"selected": PRIVATE}).json()
    assert all(value not in copy["masked"] for value in PRIVATE)
    assert client.post("/mission/cloud-preview", json={**copy, "replay": True}).status_code == 400
    restore = {**copy, "edit": copy["masked"].replace("visited", "attended")}
    assert client.post("/mission/restore", json=restore).json()["text"] == game.CASE[
        "note"
    ].replace("visited", "attended")
    restore["edit"] = restore["edit"].replace("RV_ID", "RV_SITE")
    assert client.post("/mission/restore", json=restore).status_code == 400

    recorded = client.post("/mission/audit", json={"replay": True}).json()
    files = sorted((game.ROOT / "public" / "papers").glob("*.pdf"))
    library = prepare([(p.name, p.read_bytes()) for p in files])
    assert len(library.papers) == 2
    for row in recorded["rows"]:
        proof = row["evidence"][0]
        assert any(
            i == proof["paper"] and page == proof["page"] and proof["quote"] in text
            for i, page, text, _ in library.passages
        )
    first, second = recorded["rows"]
    assert first["yes"] and not second["yes"]
    assert "13%" in second["correction"]["sentence"]
    assert "30%" in second["raw"]
    with pytest.raises(ValueError):
        game.parse_audit(json.dumps({"done": True}))


def test_approval_is_one_time_and_bound_to_the_masked_case(client, monkeypatch):
    sent = []

    async def fake_cloud(key, digest):
        text = app.exchange(key, "read", {})["masked"]
        assert digest == cloud.fingerprint(text)
        sent.append(text)
        app.exchange(key, "submit", {"edit": text.replace("visited", "attended")})

    async def in_process(origin, path, **kwargs):
        assert origin == app.ORIGIN
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app.app), base_url=origin
        ) as c:
            response = await c.post(path, headers={**HEADERS, "origin": origin}, **kwargs)
            return response.raise_for_status()

    monkeypatch.setattr(game, "workspace", in_process)
    monkeypatch.setattr(cloud, "handoff", fake_cloud)
    copy = client.post("/mission/prepare", json={"selected": PRIVATE}).json()
    preview = client.post("/mission/cloud-preview", json=copy).json()
    assert preview["prompt"] == cloud.prompt(copy["masked"])
    ticket = {**copy, "ticket": preview["ticket"]}
    assert client.post("/mission/cloud-send", json=ticket).status_code == 400
    request = {**ticket, "approved": True}
    changed = {**request, "masked": game.CASE["note"]}
    assert client.post("/mission/cloud-send", json=changed).status_code == 400
    assert client.post("/mission/cloud-cancel", json=ticket).is_success
    assert not client.post("/mission/cloud-send", json=request).is_success
    assert not sent
    request["ticket"] = client.post("/mission/cloud-preview", json=copy).json()["ticket"]
    assert client.post("/mission/cloud-send", json=request).is_success
    assert not client.post("/mission/cloud-send", json=request).is_success
    assert sent == [copy["masked"]]


def test_game_launcher_checks_the_services_it_uses(monkeypatch):
    pages = {
        "/": b'<title>ResearchVault</title><input id="masked">',
        "/example": b'{"names":[]}',
        "/app.js": b"cloud-preview",
        "/review.js": b"row.correction",
    }
    monkeypatch.setattr(launcher, "get", lambda port, path: pages[path])
    for port in (launcher.APP_PORT, launcher.CITATION_PORT):
        assert launcher.ready(port, game=True)
    pages["/"] = b"Other service"
    for port in (launcher.APP_PORT, launcher.CITATION_PORT, launcher.GAME_PORT):
        assert not launcher.ready(port, game=True)


def test_inspector_uses_only_demo_files_and_can_run_without_minilm(client, tmp_path, monkeypatch):
    from researchvault.citations import vectors

    game.demo_snapshot.cache_clear()
    monkeypatch.setenv("RV_LIBRARY_DIR", str(tmp_path))
    monkeypatch.setattr(vectors, "ARCHIVE", tmp_path / "missing")
    try:
        response = client.post("/mission/inspect", json={})
        assert response.is_success
        result = response.json()
        assert result["library"]["id"] == "RV-481"
        assert set(result["schema"]) == {"libraries", "papers", "embeddings"}
        assert [p["file"] for p in result["papers"]] == list(game.PAPERS)
        assert result["vectorBytes"] == 0
        assert all(not p["vector"] for p in result["passages"])
        assert "13%" in result["passages"][0]["text"]
        assert [r[0]["paper"] for r in result["rankings"]] == [1, 0]
        assert not list(tmp_path.iterdir())
        assert client.post("/mission/inspect", json={"sql": "SELECT 1"}).status_code == 400
        assert (
            client.post("/mission/inspect", json={}, headers={"origin": "null"}).status_code == 403
        )
    finally:
        game.demo_snapshot.cache_clear()


def test_saved_counts_are_opt_in_anonymous_and_read_only(client, tmp_path, monkeypatch):
    from researchvault.citations import library

    monkeypatch.setenv("RV_LIBRARY_DIR", str(tmp_path))
    request = "/mission/saved-counts"
    assert client.post(request, json={}).status_code == 400
    assert client.post(request, json={"totals": True}).json()["libraries"] == 0
    assert not list(tmp_path.iterdir())
    lib = prepare(game.papers())
    key = library.save("A library that must not be projected", lib, lib.uploads)
    path = library.database_path()
    original = path.read_bytes()
    result = client.post(request, json={"totals": True})
    assert result.json() == {
        "libraries": 1,
        "papers": 2,
        "bytes": sum(len(data) for data in lib.uploads.values()),
    }
    assert key not in result.text
    assert path.read_bytes() == original
    assert client.post(request, json={"totals": True, "id": key}).status_code == 400
