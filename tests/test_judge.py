"""The public judge must also work on a fresh checkout without any local models."""

import sqlite3
from contextlib import closing

import pytest

from researchvault import judge, judge_index


@pytest.mark.parametrize(
    ("query", "expected"),
    [
        ("How do I close my account?", "privacy-client"),
        ("How do I cancel automatic renewal?", "auto-renewal-service"),
        ("AStudio多少钱？", "pricing"),
        ("Who founded iFlytek?", "cogskl.iflytek.com"),
        ("如何配置 MCP？", "features#添加插件"),
        ("Where is iFlytek headquartered?", "contact-us"),
    ],
)
def test_bilingual_notes_without_database(tmp_path, query, expected):
    matches = judge.Index(tmp_path / "not-built.sqlite").search(query)
    assert matches and expected in matches[0].url


def test_sections_preserve_heading_links_and_body():
    page = b'<main><article><h1>Guide</h1><h2 id="install">Install</h2><p>Mac</p><h3 id="next">Check</h3><ul><li>Test</li></ul></article></main>'
    sections = list(judge_index.guide_sections(page, "https://example.com/guide"))
    assert [row[2].split("#")[1] for row in sections] == ["install", "next"]
    assert [row[4] for row in sections] == ["Mac", "Test"]


def test_offline_vectors_and_atomic_replacement(tmp_path, monkeypatch):
    np = pytest.importorskip("numpy")
    path = tmp_path / "judge.sqlite"
    monkeypatch.setattr(judge_index, "DATABASE", path)
    monkeypatch.setattr(judge.vectors, "ARCHIVE", path)

    def english(texts):
        return [np.eye(1, 384, int("alpha" in s), dtype="<f4").tobytes() for s in texts]

    def chinese(texts):
        return [np.eye(1, 512, int("甲" in s), dtype="<f4")[0] for s in texts]

    monkeypatch.setattr(judge.vectors, "embed", english)
    monkeypatch.setattr(judge.bge, "encoder", lambda: chinese)
    rows = [
        ("First", "第一", "https://example.com/a", "alpha", "甲"),
        ("Second", "第二", "https://example.com/b", "beta", "乙"),
    ]
    judge_index.build(rows, path)
    # No shared words. The mocked embeddings alone identify the second item.
    assert judge.retrieve("unknown")[0].title == "Second"
    assert judge.retrieve("未知")[0].title == "Second"
    with closing(sqlite3.connect(path)) as db:
        assert db.execute("select count(*) from passages").fetchone()[0] == 2
    monkeypatch.setattr(judge.bge, "encoder", lambda: lambda texts: [np.zeros(3)])
    with pytest.raises(ValueError):
        judge_index.build(rows[:1], path)
    assert judge.Index(path).passages[1].title == "Second"


def test_switching_subjects_keeps_the_previous_answer_out_of_evidence(monkeypatch):
    row = judge.Passage(
        "Quarterly results",
        "第三季度",
        "https://example.com/report#page=2",
        "Quarterly revenue",
        "单季营收约 65.64 亿元",
    )
    monkeypatch.setattr(judge, "references", lambda query: [row])

    def answer(prompt, message, schema, **options):
        assert "65.64" in prompt and "单季营收" in message
        assert "founded" not in message
        return schema(line="单季营收约 65.64 亿元。", source_ids=[1, 3])

    monkeypatch.setattr(judge.spark, "ask", answer)
    reply = judge.respond(
        {
            "language": "zh",
            "history": [
                {"speaker": "player", "line": "Who founded iFlytek?"},
                {"speaker": "visitor", "line": "It was founded in 1999."},
                {"speaker": "player", "line": "科大讯飞2026年第三季度单季营收是多少？"},
            ],
        }
    )
    assert [s["url"] for s in reply["sources"]] == [row.url]
