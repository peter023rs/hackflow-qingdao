"""Exercise Chinese, English and mixed libraries through the real upload and query paths."""

import json
import os
from io import BytesIO

import pytest
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.cidfonts import UnicodeCIDFont
from reportlab.pdfgen.canvas import Canvas
from starlette.testclient import TestClient

import rag
from researchvault.citations import audit, bge, bridge, vectors
from researchvault.citations import library as store
from researchvault.citations.server import ORIGIN, app, prepare, review

FILE = "海绵屋顶.pdf"
SECTION = "2.2 屋顶花园蓄水率"
QUESTION = "小雨期间屋顶花园保留了多少降雨量？"
QUOTE = "小雨期间，屋顶花园保留了降雨量的68%。"
SOURCE = {"file": FILE, "page": 2, "section_title": SECTION}
VEGA = audit.EXAMPLE / "papers" / "Vega-2024.pdf"


def chinese_pdf(value=68):
    buf = BytesIO()
    pdfmetrics.registerFont(UnicodeCIDFont("STSong-Light"))
    pdf = Canvas(buf)
    for lines in [
        [
            "海绵屋顶试验",
            "1 研究方法",
            "研究小组分别记录了小雨和大雨期间屋顶花园的储水量和径流量。",
        ],
        [
            SECTION,
            "小雨期间，屋顶花园保留了降雨",
            f"量的{value}%。",
            "大雨期间，屋顶花园保留了降雨量的29%。",
        ],
    ]:
        pdf.setFont("STSong-Light", 14)
        for i, line in enumerate(lines):
            pdf.drawString(50, 750 - 35 * i, line)
        pdf.showPage()
    pdf.save()
    return buf.getvalue()


@pytest.fixture
def offline(tmp_path, monkeypatch):
    monkeypatch.setenv("RV_LIBRARY_DIR", str(tmp_path))
    monkeypatch.setattr(vectors, "ARCHIVE", tmp_path / "no-minilm")
    monkeypatch.setattr(bge, "encoder", lambda: None)
    monkeypatch.setattr(rag, "STORE_DIR", tmp_path / "cli-only")
    monkeypatch.setattr(rag, "CHROMA_DIR", rag.STORE_DIR / "chroma")


def test_upload_search_ask_and_reopen_mixed_library(offline, monkeypatch):
    with TestClient(app, base_url=ORIGIN, headers={"origin": ORIGIN, "x-rv": "local"}) as client:

        def post(action, **kwargs):
            return client.post(f"/api/{action}", **kwargs).raise_for_status().json()

        original = chinese_pdf()
        uploaded = post(
            "index",
            files=[("papers", (VEGA.name, VEGA.read_bytes())), ("papers", (FILE, original))],
        )
        assert not uploaded["warnings"]
        assert [p["language"] for p in uploaded["papers"]] == ["en", "zh"]
        assert uploaded["retrieval"] == "Keywords only · Chinese TF-IDF"
        session = uploaded["session"]
        search = post("search", data={"session": session, "query": QUESTION})
        assert search["retrieval"] == "Chinese TF-IDF"
        hit = search["hits"][0]
        assert SOURCE.items() <= hit.items() and hit["paper"] == 1 and hit["score"] > 0
        assert "降雨\n量" in hit["text"]
        english = post("search", data={"session": session, "query": "62% rainfall"})
        assert english["hits"][0]["file"] == VEGA.name

        def quote_from_context(prompt, data, schema):
            assert data["question"] == QUESTION and data["passages"][0] == hit["text"]
            assert "62%" not in "".join(data["passages"])
            return schema(quote=QUOTE)

        monkeypatch.setattr(audit, "infer", quote_from_context)
        ask = post("ask", data={"session": session, "query": QUESTION})
        assert ask["answer"] == {"quote": QUOTE, "sources": [SOURCE]}
        saved = post("save", data={"session": session, "name": "Mixed"})
        key = saved["id"]
        post("release", data={"session": session})
        reopened = post("open", data={"id": key})
        new = reopened["session"]
        assert post("search", data={"session": new, "query": QUESTION}) == search
        assert store.pdf(key, FILE) == original
        monkeypatch.setattr(bridge, "active", lambda: store.current(new))
        assert bridge.search_passages(QUESTION, 1)["hits"] == [hit]
        assert bridge.ask_library(QUESTION)["answer"] == ask["answer"]
        post("release", data={"session": new})
        post("delete", data={"id": key})
        assert not store.list_saved() and not rag.STORE_DIR.exists()


def test_chinese_sources_are_isolated_and_do_not_enter_english_review(offline):
    first = prepare([(FILE, chinese_pdf(68))])
    second = prepare([(FILE, chinese_pdf(37))])
    assert "68%" in first.search(QUESTION, 1)[0]["text"]
    assert "37%" in second.search(QUESTION, 1)[0]["text"]
    assert not first.search("鲸鱼")
    assert not list(first.retrieve("The rain gardens retained 68%.", []))
    event = json.loads(next(review("The gardens retained 68%.", [], "", first)))
    assert "English PDFs" in event["error"]
    assert not rag.STORE_DIR.exists()


def test_bundled_example_and_repeated_header(offline):
    pdf = audit.EXAMPLE.parent / "web" / "roof-study-zh.pdf"
    lib = prepare([(pdf.name, pdf.read_bytes())])
    hit = lib.search(QUESTION, 1)[0]
    assert hit["page"] == 2 and hit["section_title"] == SECTION
    assert QUOTE in hit["text"]
    assert not any(
        "中文示例文献" in chunk["text"] and chunk["page_number"] == 2
        for chunk in lib.chinese_chunks
    )


def test_same_question_in_two_papers_keeps_both_filenames(offline, monkeypatch):
    lib = prepare([(FILE, chinese_pdf()), ("第二篇.pdf", chinese_pdf())])
    hits = lib.search(QUESTION, 2)
    assert {hit["file"] for hit in hits} == {FILE, "第二篇.pdf"}
    monkeypatch.setattr(audit, "infer", lambda *_: audit.Answer(quote=QUOTE))
    sources = audit.extract_answer(QUESTION, hits)["sources"]
    assert sources == [SOURCE, {**SOURCE, "file": "第二篇.pdf"}]


def test_optional_encoder_failure_falls_back(offline, monkeypatch):
    def unavailable():
        raise OSError("Missing model")

    monkeypatch.setattr(bge, "encoder", unavailable)
    lib = prepare([(FILE, chinese_pdf())])
    assert lib.retrieval == "Chinese TF-IDF"
    assert "BGE unavailable" in lib.warnings[0]
    assert lib.search(QUESTION, 1)[0]["file"] == FILE


def test_chinese_answer_must_match_one_source(monkeypatch):
    hit = {**SOURCE, "text": QUOTE.replace("降雨量", "降雨\n量")}
    for quote in ["", QUOTE.replace("68", "86"), QUOTE[:-1], "保留了降雨量的68%。"]:
        monkeypatch.setattr(audit, "infer", lambda *_, quote=quote: audit.Answer(quote=quote))
        assert audit.extract_answer(QUESTION, [hit]) is None
    monkeypatch.setattr(audit, "infer", lambda *_: audit.Answer(quote=QUOTE))
    split = [{**hit, "text": QUOTE[:8]}, {**hit, "text": QUOTE[8:], "page": 3}]
    assert audit.extract_answer(QUESTION, split) is None
    assert audit.extract_answer(QUESTION, [hit, hit]) == {"quote": QUOTE, "sources": [SOURCE]}


def test_prior_saved_libraries_and_standalone_retrieve(offline):
    import zlib

    lib = prepare([(VEGA.name, VEGA.read_bytes())])
    old = json.loads(zlib.decompress(store.pack(lib)))
    del old["papers"][0]["language"]
    del old["chinese_chunks"]
    loaded = store.unpack(zlib.compress(json.dumps(old).encode()))
    assert loaded.search("62% rainfall") == lib.search("62% rainfall")
    rag.STORE_DIR.mkdir()
    (rag.STORE_DIR / "mode.txt").write_text("tfidf")
    (rag.STORE_DIR / "chunks.json").write_text(
        json.dumps([{"text": QUOTE, "page_number": 2, "source": "private-path"}])
    )
    assert set(rag.retrieve(QUESTION)[0]) == {"text", "page_number", "section_title", "score"}
    for args in [(" ", 1), (QUESTION, False), (QUESTION, 0)]:
        with pytest.raises(ValueError):
            rag.retrieve(*args)


@pytest.mark.skipif(os.getenv("RUN_RAG") != "1", reason="Requires local BGE, Chroma and Spark")
def test_real_rag_and_spark(tmp_path, monkeypatch):
    monkeypatch.setenv("RV_LIBRARY_DIR", str(tmp_path))
    first = prepare([(FILE, chinese_pdf())])
    second = prepare([(FILE, chinese_pdf(37))])
    assert first.retrieval == second.retrieval == "BGE + Chroma"
    assert "37%" in second.search(QUESTION, 1)[0]["text"]
    key = store.save("Chinese", first, first.uploads)
    restored = store.load(key)
    hits = restored.search(QUESTION)
    assert hits == first.search(QUESTION)
    assert "68%" in hits[0]["text"] and all("37%" not in hit["text"] for hit in hits)
    assert audit.extract_answer(QUESTION, hits) == {"quote": QUOTE, "sources": [SOURCE]}


def test_reindex_keeps_existing_library_if_backup_fails(offline, tmp_path, monkeypatch):
    from unittest.mock import Mock

    chromadb = pytest.importorskip("chromadb")
    papers = tmp_path / "papers"
    papers.mkdir()
    (papers / FILE).write_bytes(chinese_pdf())
    pytest.importorskip("pymupdf")
    monkeypatch.setattr(rag, "load_embedding_function", lambda: None)
    client = Mock()
    client.get_collection.return_value.get.side_effect = OSError("unreadable index")
    monkeypatch.setattr(chromadb, "PersistentClient", lambda **kwargs: client)

    with pytest.raises(OSError, match="unreadable index"):
        rag.reindex_papers(papers)

    client.delete_collection.assert_called_once()
    assert client.delete_collection.call_args.kwargs["name"].startswith("papers_stage_")


def test_consensus_radar_keeps_tfidf_scores_and_page_numbers(offline, monkeypatch):
    monkeypatch.delenv("RV_STANCE_MODEL", raising=False)
    rag.STORE_DIR.mkdir()
    (rag.STORE_DIR / "mode.txt").write_text("tfidf")
    chunks = [
        {"source_file": FILE, "text": QUOTE, "page_number": 2},
        {"source_file": "other.pdf", "text": "完全无关", "page_number": 1},
    ]
    (rag.STORE_DIR / "chunks.json").write_text(json.dumps(chunks))
    radar = rag.consensus_radar(QUOTE)
    results = {row["paper"]: row for row in radar["results"]}
    assert results[FILE]["similarity"] == pytest.approx(1.0)
    assert results[FILE]["evidence"] == QUOTE
    assert results[FILE]["page"] == 2
    assert results["other.pdf"]["stance"] == "未提及"
