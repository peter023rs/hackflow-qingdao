"""Exercise writing, indexed libraries, corrections and reproducible data checks."""

import json
from io import BytesIO
from zipfile import ZipFile

import pytest
from docx import Document
from openpyxl import Workbook

from researchvault.citations import audit
from researchvault.citations import library as store
from researchvault.citations import manuscript as ms
from researchvault.citations.data import calculate, read_table
from researchvault.citations.server import format_copy, prepare, review


@pytest.fixture
def lib():
    return prepare(
        [(p.name, p.read_bytes()) for p in sorted((audit.EXAMPLE / "papers").glob("*.pdf"))]
    )


def test_reopen_without_extraction_and_delete(tmp_path, monkeypatch, lib):
    monkeypatch.setenv("RV_LIBRARY_DIR", str(tmp_path))
    key = store.save("Planted roofs", lib, lib.uploads)
    with pytest.raises(audit.ReviewError):
        store.save("planted roofs", lib, lib.uploads)
    assert store.list_saved() == [{"id": key, "name": "Planted roofs"}]
    monkeypatch.setattr(audit, "read_pdf", lambda *_: pytest.fail("Reparsed a stored paper"))
    saved = store.load(key)
    assert saved.papers == lib.papers
    query = "Green roofs retained 62% of rainfall"
    assert list(saved.retrieve(query, [])) == list(lib.retrieve(query, []))
    assert store.pdf(key, "Park-2023.pdf") == lib.uploads["Park-2023.pdf"]
    store.delete(key)
    assert store.list_saved() == []
    with pytest.raises(audit.ReviewError):
        store.load(key)
    with pytest.raises(audit.ReviewError):
        store.pdf(key, "Park-2023.pdf")


def test_live_cursor_and_group_roundtrip(lib, monkeypatch):
    claim = "Reflective roofs reduced peak surface temperature by 12 °C in the coastal trial."
    text = "A different claim comes first. " + claim + " The last sentence has no evidence."

    def match(query, candidate):
        assert query == claim
        if claim in candidate["text"]:
            return {**candidate, "kind": "supports", "quote": claim, "reason": "Found"}
        return None

    monkeypatch.setattr(audit, "assess", match)
    result = [json.loads(x) for x in review(text, [], "", lib, text.index("surface"))]
    row = next(r["row"] for r in result if "row" in r)
    assert row["proposals"] == [0, 3] and row["label"] == "(Park, 2023; Wells, 2025)"
    updated = ms.insert_label(claim, row["label"], "APA 7")
    assert ms.claims(updated, lib.papers)[0]["existing"] == [0, 3]
    assert not any(
        "row" in json.loads(e)
        for e in review("A sentence still being written without punctuation now", [], "", lib, 20)
    )


@pytest.mark.parametrize("style", ms.STYLES)
def test_multiple_papers_and_rejection(lib, style):
    text = "The trial showed a temperature reduction. The follow-up measured a reduction."
    rows = ms.claims(text, lib.papers)
    both = ms.layout(text, lib.papers, rows, [[0, 3], [3]], style)
    assert len(both["entries"]) == 2
    assert both["previews"][0] != rows[0]["raw"]
    single = ms.layout(text, lib.papers, rows, [[3], []], style)
    assert len(single["entries"]) == 1 and "Park" not in single["entries"][0]
    assert single["previews"][1] == rows[1]["raw"]


def test_rewrite_requires_second_pass_and_no_invented_numbers(lib, monkeypatch):
    sentence = "Nighttime electricity use decreased by 7% in buildings with reflective roofs."
    row = {
        "raw": "Electricity increased.",
        "yes": False,
        "query": "Electricity increased.",
        "markers": [],
        "evidence": [{"paper": 0, "page": 2, "quote": sentence, "kind": "contradicts"}],
    }
    monkeypatch.setattr(
        audit,
        "infer",
        lambda prompt, data, model: (
            audit.Rewrite(sentence=sentence.replace("7%", "9%"))
            if model == audit.Rewrite
            else audit.Assessment(quote=sentence, relation="supports", reason="Match")
        ),
    )
    assert audit.correction(lib, row) is None
    row["evidence"] = []
    assert audit.correction(lib, row) is None


def test_correction_propagates_to_word_and_tex(lib):
    old = "Energy use increased (Vega, 2024)."
    new = "Nighttime electricity use decreased by 7%."
    doc = Document()
    p = doc.add_paragraph()
    p.add_run("Energy use ")
    p.add_run("increased (Vega, 2024).")
    buf = BytesIO()
    doc.save(buf)
    payload = {
        "papers": [p.model_dump() for p in lib.papers],
        "text": old,
        "accepted": [[0]],
        "replacements": [new],
        "style": "APA 7",
        "export": ".docx",
    }
    out = Document(BytesIO(format_copy(payload, buf.getvalue()).body))
    assert out.paragraphs[0].text == new[:-1] + " (Park, 2023)."
    assert "Vega" not in out.paragraphs[-1].text and doc.paragraphs[0].text == old
    tex = ms.export_tex(old, "", ms.claims(old, lib.papers), [[0, 3]], lib.papers, [new])
    with ZipFile(BytesIO(tex)) as z:
        assert rb"7\%~\cite{rv1,rv4}." in z.read("manuscript.tex")
        assert z.read("references.bib").count(b"@misc") == 2


@pytest.mark.parametrize(
    ("op", "expected"),
    [("mean", "2.67"), ("median", "2"), ("min", "1"), ("max", "5"), ("sum", "8"), ("count", "3")],
)
def test_recompute_and_filter(op, expected):
    table = read_table("observations.csv", b"site,measurement\nA,1\nB,25\nA,\nA,5\nA,2\n")
    result = calculate(
        table,
        {"field": "measurement", "op": op, "group": "site", "equals": "A", "expected": expected},
    )
    assert result["yes"] and result["blank"] == 1 and result["excluded"] == 1
    assert result["rows"] == "2, 5-6" and len(result["sha256"]) == 64


def test_real_xlsx_reader_rejects_formulas_and_compares_percentages():
    # In-memory test data only. No user workbook is modified.
    wb = Workbook()
    wb.active.append(["Site"])
    wb.active.append(["A"])
    sheet = wb.create_sheet("Measurements")
    sheet.append(["outcome", "fraction", "formula"])
    for v in [("ok", 0.5), ("ok", 0.25), ("bad", 0.75)]:
        sheet.append([*v, "=A1"])
    buf = BytesIO()
    wb.save(buf)
    table = read_table("trial.xlsx", buf.getvalue(), "Measurements")
    assert table[0]["sheets"] == ["Sheet", "Measurements"]
    rate = calculate(table, {"field": "outcome", "op": "rate", "value": "ok", "expected": "66.7%"})
    assert rate["yes"] and "2 / 3" in rate["formula"]
    mismatch = calculate(
        table, {"field": "fraction", "op": "mean", "scale": "fraction", "expected": "55%"}
    )
    assert not mismatch["yes"] and mismatch["rounded"] == "50%"
    with pytest.raises(audit.ReviewError, match="formula"):
        calculate(table, {"field": "formula", "op": "mean", "expected": "1"})


def test_empty_filters_invalid_numbers_and_duplicate_headers():
    with pytest.raises(audit.ReviewError):
        read_table("bad.csv", b"count,count\n1,2\n")
    table = read_table("trial.csv", b"group,result\na,unknown\n")
    for extra in [{}, {"group": "group", "equals": "b"}]:
        with pytest.raises(audit.ReviewError):
            calculate(table, {"field": "result", "expected": "1", "op": "mean", **extra})
