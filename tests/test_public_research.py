"""The projector and the AStudio public server cannot open saved personal libraries."""

import asyncio
import json
import sys
from zipfile import ZipFile

import pytest
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client
from starlette.testclient import TestClient

from researchvault.citations import audit, collection, server, vectors
from researchvault.citations.collection import CATALOG, CHALLENGE, ROOT, public_pdf


def test_catalog_and_skill_package():
    assert len(CATALOG) == 16
    for name in CATALOG:
        assert public_pdf(name).startswith(b"%PDF")
    with ZipFile(ROOT / "output/astudio/researchvault-public.zip") as archive:
        assert archive.namelist() == ["SKILL.md"]
        assert (
            archive.read("SKILL.md").decode().splitlines()
            == (ROOT / "skills/researchvault-public/SKILL.md")
            .read_text(encoding="utf-8")
            .splitlines()
        )


def test_judge_access_and_public_integrity(monkeypatch, tmp_path):
    monkeypatch.setattr(server.app.state, "judge", True)
    origin = "http://127.0.0.1:8769"
    monkeypatch.setattr(server.app.state, "origin", origin)
    with TestClient(server.app, base_url=origin, headers={"origin": origin, "x-rv": "local"}) as c:
        config = c.get("/example").json()
        assert config["judge"] and config["challenge"] == CHALLENGE
        assert len(config["collection"]) == len(CATALOG)
        data = {"name": CHALLENGE["file"]}
        assert c.post("/api/public", data=data).content == public_pdf(data["name"])
        assert (
            c.post("/api/public", data=data, headers={"origin": server.ORIGIN}).status_code == 403
        )
        for action in ["open", "libraries", "pdf", "save", "delete"]:
            response = c.post("/api/" + action, data=data)
            assert response.status_code == 400 and "unavailable" in response.json()["error"]
        assert c.post("/api/public", data={"name": "../README.md"}).status_code == 400
        monkeypatch.setattr(collection, "PAPERS", tmp_path)
        (tmp_path / data["name"]).write_bytes(b"private paper, same filename")
        assert c.post("/api/public", data=data).status_code == 400


def test_real_chinese_papers_and_mixed_abstracts(monkeypatch):
    for name in ("paper2-computer.pdf", "paper3-psychology.pdf"):
        data = public_pdf(name)
        paper, _ = audit.read_pdf("renamed.pdf", data)
        assert paper.language == "zh" and paper.title == CATALOG[name]["title"]
        with monkeypatch.context() as m:
            m.setattr(audit, "CATALOG", {})
            assert audit.read_pdf(name, data)[0].language == "zh"


def test_scoped_mcp_server(tmp_path):
    async def exercise():
        name = CHALLENGE["file"]
        server_params = StdioServerParameters(
            command=sys.executable,
            args=["-P", "-m", "researchvault.citations.public"],
            env={"PYTHONPATH": str(ROOT), "RV_PUBLIC_PAPER": name, "RV_MODEL_DIR": str(tmp_path)},
        )
        async with stdio_client(server_params) as (r, w), ClientSession(r, w) as client:
            await client.initialize()
            tools = (await client.list_tools()).tools
            assert {t.name for t in tools} == {
                "list_public_papers",
                "search_public_paper",
                "verify_public_claim",
                "confirm_public_quote",
            }
            assert all(
                t.annotations.readOnlyHint and not t.annotations.openWorldHint for t in tools
            )
            entries = await client.call_tool("list_public_papers", {})
            assert [json.loads(c.text)["file"] for c in entries.content] == [name]
            for bad in ["../README.md", "paper15-truthfulqa.pdf", "Vega-2024.pdf"]:
                result = await client.call_tool(
                    "search_public_paper", {"filename": bad, "query": "BLEU"}
                )
                assert result.isError
            result = await client.call_tool(
                "search_public_paper", {"filename": name, "query": "BLEU 28.4"}
            )
            assert json.loads(result.content[0].text)["hits"][0]["file"] == name
            line = (
                "Our model achieves 28.4 BLEU on the WMT 2014 English- to-German translation "
                "task, improving over the existing best results, including ensembles, by over 2 BLEU."
            )
            for page, quote, expected in [
                (1, line, True),
                (2, line, False),
                (1, line.replace("28.4", "48.4"), False),
            ]:
                result = await client.call_tool(
                    "confirm_public_quote", {"filename": name, "page": page, "quote": quote}
                )
                assert json.loads(result.content[0].text)["matched"] is expected
            for invalid in [
                "No punctuation here",
                "This is one entire sentence. Here is another one.",
            ]:
                assert (
                    await client.call_tool(
                        "verify_public_claim", {"filename": name, "claim": invalid}
                    )
                ).isError

    asyncio.run(exercise())


def test_saved_public_index_does_not_replace_existing(monkeypatch, tmp_path):
    from researchvault.citations import library as store

    monkeypatch.setenv("RV_LIBRARY_DIR", str(tmp_path))
    monkeypatch.setattr(vectors, "ARCHIVE", tmp_path / "missing")
    name = CHALLENGE["file"]
    monkeypatch.setattr(collection, "CATALOG", {name: CATALOG[name]})
    original = public_pdf(name)
    key = collection.prepare()
    assert collection.prepare() == key
    monkeypatch.setattr(
        collection, "CATALOG", {"paper15-truthfulqa.pdf": CATALOG["paper15-truthfulqa.pdf"]}
    )
    with pytest.raises(ValueError, match="already uses"):
        collection.prepare()
    assert store.pdf(key, name) == original


def test_recorded_calls_follow_the_public_challenge():
    from researchvault.citations.public import confirm_public_quote

    path = ROOT / "researchvault/citations/web/astudio-run.json"
    calls = json.loads(path.read_text(encoding="utf-8"))["calls"]
    assert [c["tool"] for c in calls] == [
        "search_public_paper",
        "verify_public_claim",
        "confirm_public_quote",
        "verify_public_claim",
    ]
    assert all(c["arguments"]["filename"] == CHALLENGE["file"] for c in calls)
    _, original, confirmation, revision = calls
    assert original["arguments"]["claim"] == CHALLENGE["claim"]
    assert original["result"]["finding"] == "Contradictory evidence"
    assert confirmation["arguments"]["quote"] == original["result"]["evidence"][0]["quote"]
    assert confirmation["result"]["matched"]
    assert confirm_public_quote(**confirmation["arguments"]) == confirmation["result"]
    assert revision["arguments"]["claim"] == CHALLENGE["claim"].replace("41.8", "28.4")
    assert revision["result"]["supported"]


def test_number_is_not_evidence_for_a_different_task(monkeypatch):
    monkeypatch.setattr(
        audit, "infer", lambda *_: audit.Assessment(sentence=1, relation="supports", reason="Match")
    )
    claim = "The model scored 41.8 BLEU on the English-to-German translation task."
    assert audit.assess(claim, {"text": claim.replace("German", "French")}) is None
    assert audit.assess(claim, {"text": claim[:-5]}) is None
    assert audit.assess(claim, {"text": claim})["quote"] == claim
