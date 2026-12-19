"""Prompt E isolated synthetic generalization harness. No network or training."""

from __future__ import annotations

import csv
import io
import re
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path


def write_xlsx(path, headers, rows, sheet="Synthetic"):
    # Minimal OOXML writer. Strings are inline, so no shared string table or external relationship is needed.
    import zipfile

    def col(n):
        x = ""
        while n:
            n, r = divmod(n - 1, 26)
            x = chr(65 + r) + x
        return x

    def cell(ref, val):
        if val is None:
            return f'<c r="{ref}" t="inlineStr"><is><t></t></is></c>'
        s = str(val)
        if isinstance(val, (int, float)) and not isinstance(val, bool):
            return f'<c r="{ref}"><v>{s}</v></c>'
        escaped = (
            s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\n", "&#10;")
        )
        return f'<c r="{ref}" t="inlineStr"><is><t xml:space="preserve">{escaped}</t></is></c>'

    rows_xml = []
    for ri, vals in enumerate([headers] + [[r.get(h, "") for h in headers] for r in rows], 1):
        rows_xml.append(
            f'<row r="{ri}">'
            + "".join(cell(col(ci) + str(ri), v) for ci, v in enumerate(vals, 1))
            + "</row>"
        )
    sheet_xml = f'<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>{"".join(rows_xml)}</sheetData></worksheet>'
    workbook = f'<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="{sheet}" sheetId="1" r:id="rId1"/></sheets></workbook>'
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr(
            "[Content_Types].xml",
            '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
        )
        z.writestr(
            "_rels/.rels",
            '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
        )
        z.writestr("xl/workbook.xml", workbook)
        z.writestr(
            "xl/_rels/workbook.xml.rels",
            '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
        )
        z.writestr("xl/worksheets/sheet1.xml", sheet_xml)


def read_xlsx(path, sheet=None):
    p = Path(path)
    if p.stat().st_size > 10_000_000:
        raise ValueError("invalid_input:FileTooLarge")
    with zipfile.ZipFile(p) as z:
        names = z.namelist()
        if sum(info.file_size for info in z.infolist()) > 50_000_000:
            raise ValueError("invalid_input:ExpandedFileTooLarge")
        if any(n.startswith(("xl/externalLinks/", "xl/connections")) for n in names):
            raise ValueError("unsupported:ExternalLinks")
        wb = ET.fromstring(z.read("xl/workbook.xml"))
        ns = {
            "m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
            "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
        }
        sheets = wb.findall("m:sheets/m:sheet", ns)
        if len(sheets) != 1 and not sheet:
            raise ValueError("needs_review:SelectSheet")
        chosen = next(
            (s for s in sheets if s.get("name") == sheet),
            sheets[0] if not sheet and len(sheets) == 1 else None,
        )
        if chosen is None:
            raise ValueError("invalid_input:UnknownSheet")
        rels = ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))
        if any(x.get("TargetMode") == "External" for x in rels):
            raise ValueError("unsupported:ExternalLinks")
        rid = chosen.get("{" + ns["r"] + "}id")
        target = next(x.get("Target") for x in rels if x.get("Id") == rid)
        target = "xl/" + target.lstrip("/") if not target.startswith("/xl/") else target.lstrip("/")
        if ".." in Path(target).parts or not target.startswith("xl/"):
            raise ValueError("unsupported:UnsafeWorksheetPath")
        strings = []
        if "xl/sharedStrings.xml" in names:
            strings = [
                "".join(t.text or "" for t in item.iterfind(".//m:t", ns))
                for item in ET.fromstring(z.read("xl/sharedStrings.xml"))
            ]
        root = ET.fromstring(z.read(target))
        raw = []
        cells = 0
        for row in root.findall("m:sheetData/m:row", ns):
            vals = []
            for c in row.findall("m:c", ns):
                if c.find("m:f", ns) is not None:
                    raise ValueError("needs_review:FormulaValueUnknown")
                ref = re.fullmatch(r"([A-Z]{1,3})[1-9][0-9]*", c.get("r", ""))
                if not ref:
                    raise ValueError("invalid_input:CellReference")
                pos = 0
                for char in ref[1]:
                    pos = pos * 26 + ord(char) - 64
                if not len(vals) < pos <= 1024:
                    raise ValueError("invalid_input:ColumnRange")
                vals.extend([""] * (pos - len(vals) - 1))
                v = c.findtext("m:v", "", ns)
                if c.get("t") == "s":
                    if not v.isdecimal():
                        raise ValueError("invalid_input:StringIndex")
                    v = strings[int(v)]
                elif c.get("t") == "inlineStr":
                    v = "".join(t.text or "" for t in c.iterfind(".//m:t", ns))
                elif c.get("t", "n") not in ("n", "str"):
                    raise ValueError("unsupported:CellType")
                vals.append(v)
            if raw and len(vals) < len(raw[0]):
                vals.extend([""] * (len(raw[0]) - len(vals)))
            cells += len(vals)
            if cells > 1000000:
                raise ValueError("invalid_input:TooManyCells")
            raw.append(vals)
        return _validate_grid(raw)


def _validate_grid(raw):
    if not raw or not raw[0] or all(not str(x).strip() for x in raw[0]):
        raise ValueError("invalid_input:EmptyHeader")
    hs = [str(x).strip() for x in raw[0]]
    import unicodedata

    if "" in hs or len(hs) != len({unicodedata.normalize("NFKC", h).casefold() for h in hs}):
        raise ValueError("invalid_input:DuplicateOrBlankHeader")
    rows = []
    bad = 0
    for vals in raw[1:]:
        if len(vals) != len(hs):
            bad += 1
            continue
        rows.append(dict(zip(hs, vals)))
    return hs, rows, bad


def read_table(path, sheet=None):
    p = Path(path)
    if str(p).startswith(("\\\\", "//")):
        raise ValueError("unsupported:NetworkPath")
    if not p.is_file() or p.stat().st_size > 10_000_000:
        raise ValueError("invalid_input:MissingOrTooLarge")
    if p.suffix.lower() == ".xlsx":
        try:
            return read_xlsx(p, sheet)
        except (
            ET.ParseError,
            zipfile.BadZipFile,
            KeyError,
            IndexError,
            StopIteration,
            RuntimeError,
            AttributeError,
            TypeError,
        ):
            raise ValueError("invalid_input:MalformedWorkbook") from None
    if p.suffix.lower() != ".csv":
        raise ValueError("unsupported:Format")
    data = p.read_bytes()
    text = data.decode("utf-8-sig")
    try:
        grid = list(csv.reader(io.StringIO(text, newline=""), strict=True))
    except csv.Error:
        raise ValueError("invalid_input:MalformedCSV") from None
    return _validate_grid(grid)
