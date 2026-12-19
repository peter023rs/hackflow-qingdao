import asyncio
import json
import os
from io import BytesIO
from zipfile import ZipFile

import httpx
import pytest
from docx import Document

from researchvault.citations import audit
from researchvault.citations import manuscript as ms
from researchvault.citations.server import ORIGIN, app, format_copy, review

SAMPLE = audit.EXAMPLE
TEXT = (SAMPLE / "manuscript.md").read_text()
FILES = [(f.name, f.read_bytes()) for f in sorted((SAMPLE / "papers").glob("*.pdf"))]


@pytest.fixture
def library():
    lib = audit.Library()
    for name, data in FILES:
        lib.add(name, data)
    return lib


def test_citation_matching(library):
    rows = ms.claims(TEXT, library.papers)
    assert [r["existing"] for r in rows] == [[], [0], [2], [], []]
    assert rows[1]["markers"][0]["text"] == "(Park, 2023)"
    tex = r"Green roofs retained 62\% of rainfall during small storms~\cite{veg}."
    bib = "@article{veg, title={Water retention on planted rooftops}, year={2024}}"
    assert ms.claims(tex, library.papers, bib)[0]["existing"] == [2]
    numeric = "Reflective roofs saved energy [1].\n\nReferences\n[1] Reflective coatings in a coastal district."
    assert ms.claims(numeric, library.papers)[0]["existing"] == [0]
    ambiguous = ms.claims("Twelve buildings were selected (Park et al. 2023).", library.papers * 2)
    assert len(ambiguous) == 1 and ambiguous[0]["unresolved"]


@pytest.mark.parametrize("style", ms.STYLES)
def test_style_switch_keeps_references(library, style):
    rows = ms.claims(TEXT, library.papers)
    rendered = ms.layout(TEXT, library.papers, rows, [0, None, None, None, None], style)
    assert len(rendered["entries"]) == 2
    assert "Reflective coatings" in " ".join(rendered["entries"])
    assert rendered["previews"][0] != rows[0]["raw"]
    assert rendered["previews"][3] == rows[3]["raw"]
    if style == "IEEE":
        assert rendered["previews"][0].endswith(" [1].")
        assert rendered["previews"][2].endswith(" [2].")


def test_word_runs_and_bibtex(library):
    doc = Document()
    p = doc.add_paragraph()
    p.add_run("Reflective roofs").bold = True
    p.add_run(" reduced peak temperature.")
    doc.add_paragraph("Rainfall was retained (Vega, 2024).")
    buf = BytesIO()
    doc.save(buf)
    text = ms.read_draft("draft.docx", buf.getvalue())
    payload = {
        "text": text,
        "accepted": [0, None],
        "papers": [p.model_dump() for p in library.papers],
        "style": "IEEE",
        "export": ".docx",
    }
    output = format_copy(payload, buf.getvalue()).body
    copy = Document(BytesIO(output))
    assert copy.paragraphs[0].runs[0].bold
    assert copy.paragraphs[0].text.endswith("temperature [1].")
    assert copy.paragraphs[1].text.endswith("retained [2].")
    assert len(copy.paragraphs) == 5
    assert doc.paragraphs[0].text.endswith("temperature.")
    tex = "\\begin{document}\nReflective roofs reduced peak temperature.\n\\end{document}"
    archive = ms.export_tex(tex, "", ms.claims(tex, library.papers), [0], library.papers)
    with ZipFile(BytesIO(archive)) as z:
        assert b"~\\cite{rv1}." in z.read("manuscript.tex")
        assert b"Mina Park" in z.read("references.bib")


def test_unresolved_marker_preserved(library):
    text = "Rainfall increased substantially [37]."
    rows = ms.claims(text, library.papers)
    assert rows[0]["unresolved"]
    result = ms.layout(text, library.papers, rows, [None], "IEEE")
    assert result["changes"] == [] and result["preserve"]
    assert not audit.audit_claim(audit.Library(), "Rainfall increased.", unresolved=True)["yes"]


def test_made_up_quote_and_changed_number_rejected(monkeypatch):
    passage = {"text": "Rainfall declined by 20%."}
    for choice in [0, 1, 2]:
        evaluation = audit.Assessment(sentence=choice, relation="supports", reason="Claim matches.")
        monkeypatch.setattr(audit, "infer", lambda *_, result=evaluation: result)
        assert audit.assess("Rainfall declined by 30%.", passage) is None


def test_paper_missing_or_unreadable():
    lib = audit.Library()
    lib.add("broken.pdf", b"not a pdf")
    assert lib.warnings and not lib.papers
    assert not audit.audit_claim(lib, "Rainfall increased substantially.")["yes"]


def test_local_only_api():
    async def check():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url=ORIGIN) as c:
            r = await c.post(
                "/api/read",
                headers={"origin": "https://example.invalid", "x-rv": "local"},
                files={"draft": ("test.md", b"Test draft.")},
            )
            assert r.status_code == 403
            r = await c.post(
                "/api/read",
                headers={"origin": ORIGIN, "x-rv": "local"},
                files={"draft": ("test.md", b"Test draft.")},
            )
            assert r.json() == {"text": "Test draft."}

    asyncio.run(check())


@pytest.mark.skipif(os.getenv("RUN_SPARK") != "1", reason="Requires Spark X2.6 on loopback")
def test_live_spark_review():
    events = [json.loads(line) for line in review(TEXT, FILES, "")]
    assert events[-1] == {"done": True}
    rows = [event["row"] for event in events if "row" in event]
    assert [r["yes"] for r in rows] == [True, False, True, False, False]
    assert [r["proposal"] for r in rows] == [0, None, None, None, None]
    for row, paper, kind in zip(
        rows[:4], [0, 0, 2, 1], ["supports", "contradicts", "supports", "contradicts"], strict=True
    ):
        assert any(
            ev["paper"] == paper
            and ev["page"] == 2
            and ev["kind"] == kind
            and ev["quote"] in ev["text"]
            for ev in row["evidence"]
        )
    assert "Insufficient evidence" in rows[4]["reason"]


def test_reimport_numeric_styles_and_narrative(library):
    for marker in ["(1)", "¹", "[1]"]:
        text = f"Nighttime electricity use decreased{marker}.\n\nReferences\n1. Park M. Reflective coatings in a coastal district. 2023."
        assert ms.claims(text, library.papers)[0]["existing"] == [0]
    text = "Park (2023) found reflective roofs reduced nighttime electricity use."
    rows = ms.claims(text, library.papers)
    assert rows[0]["existing"] == [0]
    assert ms.layout(text, library.papers, rows, [None], "IEEE")["previews"][0].startswith(
        "Park [1] found"
    )
    text = "The authors investigated roof design (Park, 2023; Vega, 2024)."
    rows = ms.claims(text, library.papers)
    assert rows[0]["existing"] == [0, 2]
    assert "[1], [2]" in ms.layout(text, library.papers, rows, [None], "IEEE")["previews"][0]
    missing = text.replace("Vega", "Unknown")
    partial = ms.claims(missing, library.papers)
    assert partial[0]["unresolved"]
    assert ms.layout(missing, library.papers, partial, [None], "IEEE")["changes"] == []


def test_unsupported_language_pdf_is_skipped():
    from reportlab.pdfgen.canvas import Canvas

    buf = BytesIO()
    pdf = Canvas(buf)
    pdf.drawString(
        10,
        500,
        "Les auteurs ont étudié les effets de la chaleur sur les bâtiments dans les grandes villes de France.",
    )
    pdf.save()
    lib = audit.Library()
    lib.add("example.pdf", buf.getvalue())
    assert not lib.papers and "English or Chinese PDF" in lib.warnings[0]


def test_wrong_attribution_is_not_validated_by_another_paper(library, monkeypatch):
    def assess(query, p):
        if p["paper"] == 0 and p["page"] == 2:
            return {**p, "quote": query, "kind": "supports", "reason": "Reported directly."}
        return None

    monkeypatch.setattr(audit, "assess", assess)
    row = audit.audit_claim(
        library,
        "Reflective roofs reduced peak surface temperature by 12 °C in the coastal trial.",
        existing=[2],
    )
    assert not row["yes"] and row["proposal"] is None
    assert row["evidence"][0]["paper"] == 0


def test_missing_model_stops_review(monkeypatch):
    def unavailable(*_):
        raise ConnectionRefusedError

    monkeypatch.setattr(audit.spark, "ask", unavailable)
    last = json.loads(list(review(TEXT, FILES, ""))[-1])
    assert "Spark" in last["error"] and "done" not in last


def test_wrapped_numbered_references_are_distinct(library):
    text = """The trial compared reflective roofs [98].
Green roofs retained rainfall [99].

References
[98] M. Park,
    Reflective coatings in a
    coastal district. 2023.
[99] A. Vega, Water retention
    on planted rooftops. 2024.
"""
    assert [row["existing"] for row in ms.claims(text, library.papers)] == [[0], [2]]


def test_page_footer_year_after_long_abstract():
    from reportlab.pdfgen.canvas import Canvas

    buf = BytesIO()
    pdf = Canvas(buf)
    pdf.setTitle("A field trial of coastal roofs")
    pdf.setAuthor("Ava Wells")
    pdf.drawString(40, 720, "A field trial of coastal roofs")
    pdf.drawString(40, 690, "Ava Wells")
    pdf.drawString(40, 630, "Abstract")
    for y in range(600, 80, -10):
        pdf.drawString(
            40,
            y,
            "This study extends the 2019 and 2020 field trials measuring heat transfer in coastal buildings.",
        )
    pdf.drawString(40, 30, "arXiv:2403.12345v2 [cs.CL] 17 Sep 2025")
    pdf.save()
    paper, _ = audit.read_pdf("field.pdf", buf.getvalue())
    assert paper.year == "2025" and paper.ready


def test_partial_evidence_is_not_automatic_support(monkeypatch):
    quote = "A change in the position of relevant information affected performance."
    candidate = {"text": quote, "page": 2, "paper": 0}
    evaluation = audit.Assessment(
        sentence=1, relation="partial", reason="Only one of two claims has evidence."
    )
    monkeypatch.setattr(audit, "infer", lambda *_: evaluation)
    result = audit.assess(
        "Redundant information harms generation and changing the position of relevant information affects performance across all tested models.",
        candidate,
    )
    assert result["kind"] == "partial"


def test_affiliation_superscripts_stay_out_of_surnames():
    from reportlab.pdfgen.canvas import Canvas

    buf = BytesIO()
    pdf = Canvas(buf)
    pdf.drawString(40, 720, "Roof design in coastal districts")
    byline = pdf.beginText(40, 690)
    for name, label in (("Ava Leea", "a"), (", Victor Green", "b")):
        byline.setFont("Helvetica", 12)
        byline.setRise(0)
        byline.textOut(name)
        byline.setRise(4)
        byline.setFont("Helvetica", 8)
        byline.textOut(label)
    pdf.drawText(byline)
    pdf.drawString(40, 660, "aUniversity of Example")
    pdf.drawString(40, 640, "bInstitute of Architecture")
    pdf.drawString(40, 610, "Abstract")
    pdf.save()
    page = audit.PdfReader(BytesIO(buf.getvalue())).pages[0]
    head = audit.front_matter(page, page.extract_text())
    assert "Ava Leea, Victor Green" in head
    assert "Greenb" not in head


def test_proceedings_year_and_revision_are_both_resolvable(monkeypatch):
    from pathlib import Path

    path = Path(__file__).resolve().parents[1] / "papers/paper5-transformer-attention.pdf"
    monkeypatch.setattr(
        audit,
        "infer",
        lambda *_: audit.Header(
            title="Attention Is All You Need", authors=["Ashish Vaswani"], year="2023"
        ),
    )
    monkeypatch.setattr(audit, "CATALOG", {})
    lib = audit.Library()
    lib.add(path.name, path.read_bytes())
    paper = lib.papers[0]
    assert paper.year == "2017" and paper.revision_year == "2023"
    for year in ("2017", "2023", "2018"):
        row = ms.claims(
            f"The Transformer achieves 28.4 BLEU (Vaswani et al., {year}).", lib.papers
        )[0]
        assert row["unresolved"] == (year == "2018")
    assert any("28.4 BLEU" in text for _, _, text, _ in lib.passages)
    assert all("translatio" != text[-10:] for _, _, text, _ in lib.passages)


@pytest.mark.parametrize("quote", ["Rainfall declined by 20", "Rainfall declined by 20%."])
def test_incomplete_or_unqualified_excerpts_are_rejected(monkeypatch, quote):
    text = "In the pilot only, Rainfall declined by 20%."
    monkeypatch.setattr(audit, "infer", lambda *_: audit.Answer(quote=quote))
    assert not audit.whole_quote(quote, text)
    assert (
        audit.extract_answer("What changed?", [{"text": text, "file": "a.pdf", "page": 1}]) is None
    )
