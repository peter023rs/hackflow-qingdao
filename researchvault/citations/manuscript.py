"""Keep source offsets separate from editable citation formatting."""

import re
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile

from citeproc import (
    Citation,
    CitationItem,
    CitationStylesBibliography,
    CitationStylesStyle,
    formatter,
)
from citeproc.source.json import CiteProcJSON
from citeproc_styles import get_style_filepath
from docx import Document
from pybtex.database import parse_string

from .audit import ReviewError, clean, english

STYLES = {
    "APA 7": "apa",
    "IEEE": "ieee",
    "Nature": "nature",
    "Vancouver": "nlm-citation-sequence",
    "GB/T 7714": "china-national-standard-gb-t-7714-2015-numeric",
}
MARKER = re.compile(
    r"\[[0-9, –-]+\]|\([A-Z][^()\n]{0,150}?\s+(?:19|20)\d{2}[a-z]?\)"
    r"|\\cite[tp]?\{[^{}]+\}|\[@[^\]]+\]"
    r"|\b[A-Z][a-zA-Z'-]+(?: et al\.)? \((?:19|20)\d{2}\)"
)
# Only interpret bracketless numbers as citations if a numbered list exists.
NUMBERED = re.compile(MARKER.pattern + r"|\(\d{1,3}\)|[⁰¹²³⁴⁵⁶⁷⁸⁹]+(?=[.,;:!?\s]|$)")
BIB = re.compile(r"(?im)^\s*(?:#+\s*)?(?:references|bibliography)\s*:?\s*$")


def word(data):
    try:
        with ZipFile(BytesIO(data)) as archive:
            if sum(item.file_size for item in archive.infolist()) > 50_000_000:
                raise ReviewError("The expanded Word document exceeds 50 MB.")
        return Document(BytesIO(data))
    except Exception as exc:
        raise ReviewError(
            "Use a readable, unprotected Word document under 50 MB expanded."
        ) from exc


def read_draft(filename, data):
    ext = Path(filename).suffix.lower()
    if ext == ".docx":
        text = "\n".join(p.text for p in word(data).paragraphs)
    elif ext in (".tex", ".md", ".txt"):
        text = data.decode("utf-8-sig")
    else:
        raise ReviewError("Choose a .docx, .tex, .md or .txt manuscript.")
    if not text.strip() or len(text) > 120000:
        raise ReviewError("Choose a manuscript with 1 to 120,000 characters.")
    return text


def match_marker(marker, papers, refs):
    if ";" in marker:
        return None  # Preserve grouped attributions as a unit for manual review.
    if marker[0].isalpha() or (marker.startswith("(") and not marker[1].isdigit()):
        surname = re.split(r"[ ,]", marker.lstrip("("))[0].casefold()
        year = re.search(r"(?:19|20)\d{2}", marker)[0]
        hits = [
            i
            for i, p in enumerate(papers)
            if year in (p.year, p.revision_year)
            and surname in p.authors.split(";")[0].casefold().replace(",", " ").split()
        ]
    else:
        key = (
            marker.strip("[]@()").translate(str.maketrans("⁰¹²³⁴⁵⁶⁷⁸⁹", "0123456789"))
            if not marker.startswith("\\")
            else marker.split("{")[1][:-1]
        )
        ref = refs.get(key, "").casefold()
        hits = [
            i
            for i, p in enumerate(papers)
            if (p.title and p.title.casefold() in ref)
            or (p.doi and p.doi.casefold() in ref)
            or (not key.isdigit() and Path(p.file).stem == key)
        ]
    return hits[0] if len(hits) == 1 else None


def resolve_group(marker, papers, refs):
    if marker.startswith("(") and ";" in marker:
        parts = ["(" + part.strip() + ")" for part in marker[1:-1].split(";")]
        if any(not MARKER.fullmatch(part) for part in parts):
            return [None]
    elif marker.startswith("[") and re.fullmatch(r"\[[0-9, ]+\]", marker):
        parts = ["[" + part.strip() + "]" for part in marker[1:-1].split(",")]
    elif marker.startswith("\\cite"):
        parts = [r"\cite{" + key.strip() + "}" for key in marker.split("{")[1][:-1].split(",")]
    else:
        parts = [marker]
    return [match_marker(part, papers, refs) for part in parts]


def claims(text, papers, bib=""):
    body, *tail = BIB.split(text, 1)
    if not english(body) and len(body) > 100:
        raise ReviewError("This review supports English manuscripts only.")
    refs = {}
    if tail:
        # PDF and Word bibliographies often wrap between the authors and title.
        starts = list(re.finditer(r"(?m)^[ \t]*(?:\[(\d+)\]|(\d+)\.(?=\s))", tail[0]))
        for n, m in enumerate(starts):
            end = starts[n + 1].start() if n + 1 < len(starts) else len(tail[0])
            refs[m[1] or m[2]] = clean(tail[0][m.end() : end])
    pattern = NUMBERED if refs else MARKER
    if bib:
        try:
            for key, record in parse_string(bib, "bibtex").entries.items():
                refs[key] = (
                    record.fields.get("title", "").replace("{", "").replace("}", "")
                    + " "
                    + record.fields.get("doi", "")
                )
        except Exception as exc:
            raise ReviewError("Unable to read the BibTeX references.") from exc
    rows = []
    for line in re.finditer(r"[^\n]+", body):
        if (
            line[0]
            .lstrip()
            .startswith(
                (
                    "#",
                    "%",
                    "\\document",
                    "\\begin",
                    "\\end",
                    "\\section",
                    "\\title",
                    "\\usepackage",
                    "\\author",
                    "\\bibliography",
                )
            )
        ):
            continue
        # Mask punctuation inside markers such as "(Lee et al. 2024)" without
        # moving insertion points in the original manuscript.
        masked = pattern.sub(lambda m: "X" * len(m[0]), line[0])
        for match in re.finditer(r"\S.*?(?:[.!?](?=\s|$)|$)", masked):
            raw = line[0][match.start() : match.end()].rstrip()
            markers = list(pattern.finditer(raw))
            query = (
                clean(pattern.sub("", raw))
                .replace(" .", ".")
                .replace(r"\%", "%")
                .replace("~.", ".")
            )
            if not markers and (
                len(query.split()) < 4
                or not query.endswith((".", "!", "?"))
                and len(query.split()) < 8
            ):
                continue
            start = line.start() + match.start()
            grouped = [resolve_group(m[0], papers, refs) for m in markers]
            ids = [i for group in grouped for i in group]
            existing = [i for i in ids if i is not None]
            end = start + len(raw.rstrip(".!?"))
            rows.append(
                {
                    "start": start,
                    "end": start + len(raw),
                    "raw": raw,
                    "query": query,
                    "existing": existing,
                    "unresolved": None in ids,
                    "markers": [
                        {
                            "start": start + m.start(),
                            "end": start + m.end(),
                            "ids": group,
                            "text": m[0],
                        }
                        for m, group in zip(markers, grouped, strict=True)
                    ],
                    "insert": end,
                }
            )
    if not rows:
        raise ReviewError("No English claims found. Use complete sentences in the manuscript body.")
    return rows


def csl(paper, i):
    names = []
    for author in paper.authors.split(";"):
        if "," in author:
            family, given = author.split(",", 1)
        else:
            given, _, family = author.strip().rpartition(" ")
        names.append({"family": family.strip(), "given": given.strip()})
    record = {
        "id": str(i),
        "type": "article-journal",
        "author": names,
        "title": paper.title,
        "issued": {"date-parts": [[int(paper.year)]]},
    }
    if paper.doi:
        record["DOI"] = paper.doi
    return record


def render(papers, groups, style):
    if not groups:
        return {}, []
    ids = list(dict.fromkeys(i for group in groups for i in group))
    source = CiteProcJSON([csl(papers[i], i) for i in ids])
    rules = CitationStylesStyle(get_style_filepath(STYLES[style]), validate=False)
    bibliography = CitationStylesBibliography(rules, source, formatter.plain)
    cites = {g: Citation([CitationItem(str(i)) for i in g]) for g in groups}
    for cite in cites.values():
        bibliography.register(cite)
    bibliography.sort()
    labels = {g: str(bibliography.cite(cite, None)) for g, cite in cites.items()}
    if style == "Nature":
        labels = {
            g: s.translate(str.maketrans("0123456789", "⁰¹²³⁴⁵⁶⁷⁸⁹")) for g, s in labels.items()
        }
    entries = [
        re.sub(r"^(\[\d+\]|\d+\.)(?=\S)", r"\1 ", str(v)) for v in bibliography.bibliography()
    ]
    return labels, entries


def revise(text, changes):
    for start, end, value in reversed(changes):
        text = text[:start] + value + text[end:]
    return text


def export_word(data, text, changes, entries):
    doc = word(data)
    paragraphs = doc.paragraphs
    if "\n".join(p.text for p in paragraphs) != text:
        raise ReviewError("The document changed. Run the review again.")
    offset = 0
    for p in paragraphs:
        end = offset + len(p.text)
        edits = [(s - offset, e - offset, v) for s, e, v in changes if offset <= s <= e <= end]
        offset = end + 1
        if not edits:
            continue
        if "".join(r.text for r in p.runs) != p.text or p._p.xpath(
            ".//w:fldChar | .//w:drawing | .//w:instrText"
        ):
            raise ReviewError(
                "A citation overlaps a Word field, link or drawing. Use the text preview for this paragraph."
            )
        for start, stop, value in reversed(edits):
            pos = 0
            placed = False
            for run in p.runs:
                limit = pos + len(run.text)
                if limit >= start and pos <= stop:
                    left = run.text[: max(0, start - pos)]
                    right = run.text[max(0, stop - pos) :]
                    run.text = left + ("" if placed else value) + right
                    placed = True
                pos = limit
    if entries:
        doc.add_heading("References" if not BIB.search(text) else "Additional references", level=1)
        for entry in entries:
            doc.add_paragraph(entry)
    output = BytesIO()
    doc.save(output)
    return output.getvalue()


def group_ids(item):
    if item is None:
        return ()
    return tuple(dict.fromkeys(item if isinstance(item, list) else [item]))


def insert_label(sentence, label, style):
    if not label:
        return sentence
    pos = len(sentence.rstrip(".!?"))
    return sentence[:pos] + ("" if style == "Nature" else " ") + label + sentence[pos:]


def layout(text, papers, rows, accepted, style, replacements=None):
    # Preserve unresolved markers and pre-existing bibliography numbering.
    replacements = replacements or [None] * len(rows)
    preserve = bool(BIB.search(text)) or any(
        r["unresolved"] or any(not papers[i].ready for i in r["existing"]) for r in rows
    )
    if preserve:
        style = "APA 7"
    groups = []
    for row, item, replacement in zip(rows, accepted, replacements, strict=True):
        if not preserve and not replacement:
            groups.extend(tuple(m["ids"]) for m in row["markers"])
        if group_ids(item):
            groups.append(group_ids(item))
    labels, entries = render(papers, groups, style)
    changes, previews = [], []
    for row, item, replacement in zip(rows, accepted, replacements, strict=True):
        edits = []
        group = group_ids(item)
        if replacement:
            value = insert_label(replacement, labels.get(group, ""), style)
            edits.append((row["start"], row["end"], value))
        else:
            if not preserve:
                for m in row["markers"]:
                    label = labels[tuple(m["ids"])]
                    if m["text"][0].isalpha():
                        if style == "APA 7":
                            continue
                        label = m["text"].split(" (")[0] + " " + label
                    edits.append((m["start"], m["end"], label))
            if group:
                value = ("" if style == "Nature" else " ") + labels[group]
                edits.append((row["insert"], row["insert"], value))
        changes.extend(edits)
        start = row["start"]
        previews.append(revise(row["raw"], [(s - start, e - start, v) for s, e, v in edits]))
    return {
        "changes": changes,
        "previews": previews,
        "entries": entries,
        "preserve": preserve,
        "style": style,
    }


def export_tex(text, bib, rows, accepted, papers, replacements=None):
    # No TeX execution. Escape PDF-derived values and keep existing citation keys intact.
    def escape(value):
        return re.sub(
            r"[\\{}%#$&_~^]",
            lambda m: {
                "\\": r"\textbackslash{}",
                "~": r"\textasciitilde{}",
                "^": r"\textasciicircum{}",
            }.get(m[0], "\\" + m[0]),
            value,
        )

    edits = []
    keys = {}

    def key_for(i):
        nonlocal bib
        if i not in keys:
            key = f"rv{i + 1}"
            while re.search(r"[{(]\s*" + key + r"\s*,", bib, re.IGNORECASE):
                key += "a"
            keys[i] = key
            p = papers[i]
            bib += (
                "\n@misc{"
                + key
                + ",\n  title = {"
                + escape(p.title)
                + "},\n  author = {"
                + escape(p.authors.replace("; ", " and "))
                + "},\n  year = {"
                + p.year
                + "}\n}\n"
            )
        return keys[i]

    for row, item, replacement in zip(
        rows, accepted, replacements or [None] * len(rows), strict=True
    ):
        group = group_ids(item)
        marker = r"~\cite{" + ",".join(key_for(i) for i in group) + "}" if group else ""
        if replacement:
            value = insert_label(escape(replacement), marker, "Nature")
            edits.append((row["start"], row["end"], value))
        elif marker:
            edits.append((row["insert"], row["insert"], marker))
    draft = revise(text, edits)
    if re.search(r"\\bibliography\{[^}]+\}", draft):
        draft = re.sub(r"\\bibliography\{[^}]+\}", lambda _: r"\bibliography{references}", draft)
    elif re.search(r"\\addbibresource\{[^}]+\}", draft):
        draft = re.sub(
            r"\\addbibresource\{[^}]+\}", lambda _: r"\addbibresource{references.bib}", draft
        )
    elif keys:
        pos = draft.find(r"\end{document}")
        pos = len(draft) if pos < 0 else pos
        draft = (
            draft[:pos]
            + "\n"
            + r"\bibliographystyle{plain}"
            + "\n"
            + r"\bibliography{references}"
            + "\n"
            + draft[pos:]
        )
    buf = BytesIO()
    with ZipFile(buf, "w") as z:
        z.writestr("manuscript.tex", draft)
        z.writestr("references.bib", bib)
    return buf.getvalue()
