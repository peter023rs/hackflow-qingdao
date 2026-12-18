"""Exercise the actual MCP transport, retrieval boundaries and source attribution."""

import asyncio
import json
import os
import sys
from contextlib import closing

import httpx
import pytest
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

from researchvault.citations import audit, vectors
from researchvault.citations import library as store
from researchvault.citations.server import ORIGIN, app, prepare

PAPERS = audit.EXAMPLE / "papers"
QUESTION = "What portion of precipitation did the gardens hold back?"
QUOTE = "Green roofs retained 62% of rainfall during small storms."


def examples():
    return [(f.name, f.read_bytes()) for f in sorted(PAPERS.glob("*.pdf"))]


def test_keywords_only_and_api(tmp_path, monkeypatch):
    monkeypatch.setattr(vectors, "ARCHIVE", tmp_path / "missing")
    lib = prepare(examples())
    assert lib.retrieval == "Keywords only" and not lib.search(QUESTION)
    assert lib.search("62% rainfall")[0]["page"] == 2
    key = store.remember(lib)
    monkeypatch.setattr(audit, "infer", lambda *_: audit.Answer(quote=QUOTE))

    async def exercise():
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),
            base_url=ORIGIN,
            headers={"origin": ORIGIN, "x-rv": "local"},
        ) as client:
            data = {"query": "62% rainfall", "session": key}
            r = await client.post("/api/ask", data=data)
            assert r.json()["answer"] == {
                "quote": QUOTE,
                "sources": [{"file": "Vega-2024.pdf", "page": 2}],
            }
            assert (
                await client.post("/api/search", data={**data, "query": "  "})
            ).status_code == 400
            store.release(key)
            assert (await client.post("/api/search", data=data)).status_code == 400

    asyncio.run(exercise())


def test_hallucinated_answer_abstains(monkeypatch):
    monkeypatch.setattr(audit, "infer", lambda *_: audit.Answer(quote=QUOTE.replace("62", "92")))
    assert audit.extract_answer(QUESTION, [{"text": QUOTE}]) is None
    assert audit.extract_answer(QUESTION, []) is None


def test_vector_snapshot_and_isolation(tmp_path, monkeypatch):
    pytest.importorskip("sqlite_vec")
    monkeypatch.setenv("RV_LIBRARY_DIR", str(tmp_path))
    monkeypatch.setattr(vectors, "ARCHIVE", PAPERS / "Vega-2024.pdf")
    monkeypatch.setattr(vectors, "encoder", lambda: None)
    calls = []

    def embed(texts):
        import struct

        calls.extend(texts)
        return [
            struct.pack(
                "<384f",
                int("62%" in t or t == QUESTION),
                int("62%" not in t and t != QUESTION),
                *([0] * 382),
            )
            for t in texts
        ]

    monkeypatch.setattr(vectors, "embed", embed)
    lib = prepare(examples())
    key = store.save("Example", lib, lib.uploads)
    other = prepare(examples()[:1])
    assert not other.search(QUESTION)
    calls.clear()
    saved = store.load(key)
    assert not calls
    assert saved.search(QUESTION)[0]["file"] == "Vega-2024.pdf"
    assert calls == [QUESTION]
    with closing(store.connection()) as db, db:
        db.execute("UPDATE embeddings SET model='old'")
    calls.clear()
    assert store.load(key).vectors and len(calls) == len(lib.passages)
    store.delete(key)
    with closing(store.connection()) as db:
        assert not db.execute("SELECT * FROM embeddings").fetchall()


def test_stdio_limited_to_selected_library(tmp_path, monkeypatch):
    monkeypatch.setenv("RV_LIBRARY_DIR", str(tmp_path))
    monkeypatch.setattr(vectors, "ARCHIVE", tmp_path / "missing")
    lib = prepare(examples()[:1])
    key = store.save("First paper only", lib, lib.uploads)

    async def exercise():
        server = StdioServerParameters(
            command=sys.executable,
            args=["-m", "researchvault.citations.bridge"],
            env={
                "RV_CITATION_LIBRARY": key,
                "RV_LIBRARY_DIR": str(tmp_path),
                "RV_MODEL_DIR": str(tmp_path),
            },
        )
        async with (
            stdio_client(server) as (reader, writer),
            ClientSession(reader, writer) as client,
        ):
            await client.initialize()
            assert {t.name for t in (await client.list_tools()).tools} == {
                "search_passages",
                "check_claim",
                "ask_library",
            }
            search = await client.call_tool("search_passages", {"query": "nighttime electricity"})
            result = json.loads(search.content[0].text)
            assert result["example"] is False
            assert result["hits"][0]["file"] == "Park-2023.pdf"
            assert not json.loads(
                (await client.call_tool("search_passages", {"query": "62% rainfall"}))
                .content[0]
                .text
            )["hits"]
            assert (
                await client.call_tool(
                    "check_claim", {"claim": QUOTE, "cited_file": "Vega-2024.pdf"}
                )
            ).isError
            assert (
                await client.call_tool("search_passages", {"query": "roofs", "limit": 99})
            ).isError
            assert (await client.call_tool("get_masked_copy", {})).isError

    asyncio.run(exercise())


@pytest.mark.skipif(os.getenv("RUN_SEMANTIC") != "1", reason="Requires local MiniLM and Spark")
def test_live_semantic_mcp():
    async def exercise():
        server = StdioServerParameters(
            command=sys.executable,
            args=["-m", "researchvault.citations.bridge"],
            env={"RV_MODEL_DIR": str(vectors.ARCHIVE.parents[1])},
        )
        async with (
            stdio_client(server) as (reader, writer),
            ClientSession(reader, writer) as client,
        ):
            await client.initialize()
            answer = await client.call_tool("ask_library", {"question": QUESTION})
            data = json.loads(answer.content[0].text)
            assert data["retrieval"] == "MiniLM + keywords" and data["example"]
            assert data["answer"] == {
                "quote": QUOTE,
                "sources": [{"file": "Vega-2024.pdf", "page": 2}],
            }
            result = await client.call_tool(
                "check_claim",
                {
                    "claim": "In the coastal trial, reflective roofs increased nighttime electricity use (Park, 2023)."
                },
            )
            check = json.loads(result.content[0].text)
            assert not check["supported"] and check["finding"] == "Contradictory evidence"
            assert check["evidence"][0]["page"] == 2

    asyncio.run(exercise())
