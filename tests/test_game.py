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


def test_venue_local_context_and_turn_limits(client, monkeypatch):
    from researchvault import venue

    def reply(system, text, schema, **options):
        assert "13%" in system and "30%" in system
        assert all(value not in system for value in PRIVATE)
        assert text.endswith(turn["history"][-1]["line"])
        assert options == {"max_tokens": 160, "timeout": 10, "temperature": 0.55}
        return schema(gesture="point", line="原文写的是 13%。", next_speaker="near")

    monkeypatch.setattr(venue.spark, "ask", reply)
    turn = {
        "event": "question",
        "speaker": "window",
        "language": "zh",
        "history": [{"speaker": "player", "line": "原文写的是多少？"}],
    }
    url = "/mission/venue"
    assert client.post(url, json=turn).json() == {
        "local": True,
        "gesture": "point",
        "line": "原文写的是 13%。",
        "next_speaker": "near",
    }
    assert client.post(url, json=turn, headers={"origin": app.ORIGIN}).status_code == 403
    for change in [
        {"speaker": "player"},
        {"event": "cloud-send"},
        {"history": []},
        {"history": turn["history"] * 9},
        {"history": [{"speaker": "player", "line": "a" * 181}]},
        {"model": "external"},
    ]:
        assert client.post(url, json={**turn, **change}).status_code == 400


@pytest.mark.parametrize("failure", [TimeoutError(), ValueError("Incomplete answer")])
def test_venue_falls_back_when_spark_is_unavailable(client, monkeypatch, failure):
    from researchvault import venue

    def unavailable(*args, **kwargs):
        raise failure

    monkeypatch.setattr(venue.spark, "ask", unavailable)
    response = client.post(
        "/mission/venue",
        json={"event": "arrival", "speaker": "aisle", "language": "en", "history": []},
    )
    assert response.json() == {"local": False}


def test_passersby_have_individual_prompts_and_no_access_to_the_team_case(client, monkeypatch):
    from researchvault import venue

    def reply(system, text, schema, **options):
        person = venue.VISITORS[json.loads(text)["visitor"]]
        assert person["bio"] in system
        assert "13%" not in system and "30%" not in system
        assert all(value not in system for value in PRIVATE)
        return schema(gesture="wave", line=person["en"])

    monkeypatch.setattr(venue.spark, "ask", reply)
    turn = {"event": "arrival", "language": "en", "history": []}
    for name, person in venue.VISITORS.items():
        response = client.post("/mission/venue", json={**turn, "visitor": name})
        assert response.json() == {"local": True, "gesture": "wave", "line": person["en"]}
    for change in [
        {"visitor": "unknown"},
        {"visitor": "mei", "event": "draft"},
        {"visitor": "mei", "event": "question"},
        {"visitor": "mei", "history": [{"speaker": "near", "line": "Hi"}]},
        {"speaker": "aisle", "table": "TideWalk"},
    ]:
        assert client.post("/mission/venue", json={**turn, **change}).status_code == 400


@pytest.mark.parametrize("who", [{"visitor": "an"}, {"speaker": "window"}])
def test_npc_follows_topic_changes_and_keeps_its_project_background(client, monkeypatch, who):
    from researchvault import venue

    prompts = []
    answers = iter(["My project.", "21", "The capital is Paris.", "A new idea."])

    def ask(system, text, schema, **kwargs):
        prompts.append((system, text))
        answer = {"line": next(answers), "gesture": "talk"}
        if schema is venue.Decision:
            answer["next_speaker"] = "near"
        return schema(**answer)

    monkeypatch.setattr(venue.spark, "ask", ask)
    history = []
    for question, answer in [
        ("Tell me about your project.", "My project."),
        ("1+1", "2"),
        ("What is the capital of France?", "The capital is Paris."),
        ("What would you improve in your project?", "A new idea."),
    ]:
        history.append({"speaker": "player", "line": question})
        response = client.post(
            "/mission/venue",
            json={
                **who,
                "language": "en",
                "event": "question",
                "history": history,
                "spoken": False,
            },
        ).json()
        assert response["line"] == answer
        assert "speech" not in response
        assert prompts[-1][1].endswith(question)
        history.append({"speaker": who.get("speaker", "visitor"), "line": response["line"]})
    project = "Spare Key" if "visitor" in who else "ResearchVault"
    assert project in prompts[0][0] and project in prompts[3][0]
    assert project not in prompts[1][0] and project not in prompts[2][0]
    assert "capital of France" in prompts[3][1]


def test_repeat_encounter_uses_history_instead_of_replaying_the_greeting(client, monkeypatch):
    from researchvault import venue

    def pick_up(system, text, schema, **kwargs):
        assert venue.VISITORS["mei"]["project"]["en"] in system
        assert "ferry" in text and "spoken" not in text
        return schema(gesture="talk", line="Remember the ferry?")

    monkeypatch.setattr(venue.spark, "ask", pick_up)
    response = client.post(
        "/mission/venue",
        json={
            "visitor": "mei",
            "event": "arrival",
            "recorded": True,
            "spoken": False,
            "language": "en",
            "history": [{"speaker": "player", "line": "I heard a ferry."}],
        },
    ).json()
    assert response == {"local": True, "gesture": "talk", "line": "Remember the ferry?"}


def test_judge_retrieves_bilingual_sources_and_fails_closed(client, monkeypatch):
    def answer(prompt, text, schema, **options):
        assert "STDIO" in prompt and "1999" not in prompt
        assert "配置 MCP" in text
        return schema(line="打开插件中心。", source_ids=[1])

    monkeypatch.setattr(game.judge.spark, "ask", answer)
    question = {"language": "zh", "history": [{"speaker": "player", "line": "如何配置 MCP？"}]}
    reply = client.post("/mission/judge", json=question).json()
    assert reply["local"] and reply["sources"][0]["title"] == "MCP"
    assert client.post("/mission/judge", json={**question, "history": []}).status_code == 400
    assert (
        client.post("/mission/judge", json=question, headers={"origin": app.ORIGIN}).status_code
        == 403
    )

    def unavailable(*args, **kwargs):
        raise OSError

    monkeypatch.setattr(game.judge.spark, "ask", unavailable)
    question = {
        "language": "en",
        "history": [{"speaker": "player", "line": "Who founded iFlytek?"}],
    }
    reply = client.post("/mission/judge", json=question).json()
    assert not reply["local"] and "1999" in reply["line"]
    assert reply["sources"][0]["url"].startswith("https://cogskl.iflytek.com/")


def test_booth_uses_only_the_example_and_never_accepts_an_app_path(client, monkeypatch):
    monkeypatch.setenv("RV_CITATION_LIBRARY", "private")
    monkeypatch.setattr(game, "extract_answer", lambda query, hits: hits[0]["file"])
    monkeypatch.setattr(game, "open_astudio", lambda: True)
    assert client.post("/mission/judge-example", json={}).json()["answer"] == "Vega-2024.pdf"
    assert client.get("/papers/Vega-2024.pdf").content.startswith(b"%PDF")
    assert client.post("/mission/judge-example", json={"library": "private"}).status_code == 400
    assert client.post("/mission/open-astudio", json={"open": "desktop"}).json()["opened"]
    assert client.post("/mission/open-astudio", json={"open": "other"}).status_code == 400


def test_science_replay_is_fixed_and_scoped_to_the_browser(client):
    import time

    path = "/mission/scientific-"
    data = {"case_id": "hardness-v1", "replay": True}
    assert client.post(path + "run", json={**data, "rows": [1]}).status_code == 400
    assert client.post(path + "run", json=data, headers={"origin": "null"}).status_code == 403
    reply = client.post(path + "run", json=data).raise_for_status().json()
    status = {"run_id": reply["run_id"]}
    for _ in range(20):
        if reply["status"] != "running":
            break
        time.sleep(0.2)
        reply = client.post(path + "status", json=status).raise_for_status().json()
    assert reply["status"] == "awaiting_confirmation"
    assert reply["mode"] == "replay"
    assert reply["result"]["metrics"]["mae"] == 2
    assert reply["result"]["claim_check"]["matches"] is False
    confirm = {**status, "decision": "accept_correction"}
    assert client.post(path + "confirm", json=confirm).status_code == 403
    client.cookies.clear()
    assert client.post(path + "status", json=status).status_code == 403
