"""Recompute a user-selected statistic from raw observations, without executing formulas."""

import csv
import hashlib
import re
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation, localcontext
from io import BytesIO, StringIO
from pathlib import Path
from statistics import median
from zipfile import ZipFile

from openpyxl import load_workbook

from .audit import ReviewError

LIMIT = 100_000
NUMBER = re.compile(
    r"(?<![\w.])[-+−]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:[eE][+-]?\d+)?%?(?!\w)"
)


def read_table(name, content, sheet=""):
    if not content or len(content) > 20_000_000:
        raise ReviewError("Use a nonempty CSV or XLSX file under 20 MB.")
    book = None
    sheets = []
    try:
        ext = Path(name).suffix.lower()
        if ext == ".csv":
            text = content.decode("utf-8-sig")
            try:
                dialect = csv.Sniffer().sniff(text[:8192], delimiters=",;\t")
            except csv.Error:
                dialect = csv.excel
            records = csv.reader(StringIO(text, newline=""), dialect, strict=True)
        elif ext == ".xlsx":
            with ZipFile(BytesIO(content)) as archive:
                if sum(z.file_size for z in archive.infolist()) > 100_000_000:
                    raise ReviewError("Expanded workbook exceeds 100 MB.")
            book = load_workbook(
                BytesIO(content), read_only=True, data_only=False, keep_links=False
            )
            sheets = book.sheetnames
            sheet = sheet or sheets[0]
            ws = book[sheet]
            if (ws.max_column or 0) > 256 or (ws.max_row or 0) > LIMIT + 1:
                raise ReviewError("Use a sheet with up to 256 columns and 100,000 data rows.")
            records = ws.iter_rows(values_only=True)
        else:
            raise ReviewError("Choose a CSV or XLSX dataset.")
        fields = [str(v).strip() if v is not None else "" for v in next(records, [])]
        if not fields or len(fields) > 256 or not all(fields) or len(fields) != len(set(fields)):
            raise ReviewError("Use up to 256 distinct, nonempty column headings in row 1.")
        rows = []
        for n, record in enumerate(records, 2):
            if n > LIMIT + 1 or (n - 1) * len(fields) > 2_000_000:
                raise ReviewError("Use at most 100,000 rows and 2 million cells.")
            row = [str(x).strip() if x is not None else "" for x in record]
            if not any(row):
                continue
            if len(row) != len(fields):
                raise ReviewError(f"Row {n} does not match the header width.")
            rows.append((n, row))
        if not rows:
            raise ReviewError("The dataset has no observations.")
        return {
            "file": Path(name).name,
            "sha256": hashlib.sha256(content).hexdigest(),
            "sheet": sheet if book else "",
            "sheets": sheets,
            "fields": fields,
            "count": len(rows),
        }, rows
    except ReviewError:
        raise
    except Exception as exc:
        raise ReviewError(
            "Could not read this file. Use UTF-8 CSV or an unprotected XLSX workbook."
        ) from exc
    finally:
        if book is not None:
            book.close()


def decimal(value):
    if not NUMBER.fullmatch(value) or len(value) > 60:
        raise ReviewError("Use ordinary numeric observations without formulas or unit labels.")
    try:
        n = Decimal(value.replace(",", "").replace("−", "-").rstrip("%"))
        if n.adjusted() not in range(-40, 41):
            raise ReviewError("Magnitude outside the supported range.")
        return n
    except InvalidOperation as exc:
        raise ReviewError("Invalid number.") from exc


def ranges(indices):
    groups = []
    for i in indices:
        if groups and groups[-1][1] + 1 == i:
            groups[-1][1] = i
        else:
            groups.append([i, i])
    return ", ".join(str(a) if a == b else f"{a}-{b}" for a, b in groups)


def calculate(table, options):
    meta, rows = table
    op = options["op"]
    expected = options["expected"]
    reported = decimal(expected)
    field = options["field"]
    col = meta["fields"].index(field)
    group = options.get("group", "")
    if group:
        idx = meta["fields"].index(group)
        if any(row[idx].startswith("=") for _, row in rows):
            raise ReviewError("Export formula columns as values before filtering.")
        rows = [(n, row) for n, row in rows if row[idx] == options["equals"].strip()]
    if not rows:
        raise ReviewError("No rows match this filter.")
    values = [(n, row[col]) for n, row in rows if row[col]]
    if not values:
        raise ReviewError("No nonempty values in the selected column.")
    if any(v.startswith("=") for _, v in values):
        raise ReviewError("Export the selected formula column as values before checking it.")
    count = len(values)
    percent = expected.endswith("%")
    with localcontext() as ctx:
        ctx.prec = 128
        if op == "rate":
            target = options["value"].strip()
            if not target or not percent:
                raise ReviewError(
                    "For a percentage, select a reported % and enter the matching value."
                )
            hits = sum(v == target for _, v in values)
            actual = Decimal(hits) * 100 / count
            formula = f"{hits} / {count} × 100 (value = {target})"
        elif op == "count":
            if percent:
                raise ReviewError("Select a count, not a percentage.")
            actual = Decimal(count)
            formula = f"Count of nonempty observations = {count}"
        else:
            try:
                nums = [decimal(v) for _, v in values]
            except ReviewError as exc:
                raise ReviewError(
                    "This column contains nonnumeric values. Use a numeric column or select a rate or count."
                ) from exc
            if len({v.endswith("%") for _, v in values}) > 1:
                raise ReviewError("The column mixes percentages with plain numbers.")
            if values[0][1].endswith("%") and not percent:
                raise ReviewError("Select a reported percentage for this column.")
            scale = options.get("scale", "units")
            if scale == "fraction":
                if not percent or values[0][1].endswith("%") or any(v < 0 or v > 1 for v in nums):
                    raise ReviewError(
                        "Fraction conversion requires raw values from 0 to 1 and a reported %."
                    )
                nums = [v * 100 for v in nums]
            total = sum(nums)
            if op == "mean":
                actual = total / count
                formula = f"{total} / {count}"
            elif op in {"sum", "median", "min", "max"}:
                actual = {"sum": sum, "median": median, "min": min, "max": max}[op](nums)
                formula = f"{op} of {count} values"
            else:
                raise ReviewError("Unknown calculation.")
            if scale == "fraction":
                formula += " after converting fractions to percentages"
        rounded = actual.quantize(
            Decimal(1).scaleb(reported.as_tuple().exponent), rounding=ROUND_HALF_UP
        )
    suffix = "%" if percent else ""
    return {
        **meta,
        "settings": options,
        "reported": expected,
        "actual": f"{actual:.12g}" + suffix,
        "rounded": format(rounded, "f") + suffix,
        "yes": rounded == reported,
        "formula": formula,
        "used": count,
        "blank": len(rows) - count,
        "excluded": meta["count"] - len(rows),
        "rows": ranges(n for n, _ in values),
    }
