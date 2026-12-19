"""Read-only AStudio tools for the bundled public PDFs. No saved-library or note access."""

import os
import re
from functools import lru_cache
from io import BytesIO
from typing import Annotated

from mcp.server.fastmcp import FastMCP
from mcp.types import ToolAnnotations
from pydantic import Field
from pypdf import PdfReader

from .audit import Library, ReviewError, audit_claim, clean, whole_quote
from .collection import CATALOG, public_pdf
from .manuscript import claims

mcp = FastMCP("ResearchVault public research", log_level="ERROR")
READ_ONLY = ToolAnnotations(readOnlyHint=True, destructiveHint=False, openWorldHint=False)
LIMIT_TO = os.getenv("RV_PUBLIC_PAPER")
Query = Annotated[str, Field(min_length=1, max_length=1000)]


def allowed_pdf(filename):
    if LIMIT_TO is not None and filename != LIMIT_TO:
        raise ReviewError("This AStudio session is restricted to one public paper.")
    return public_pdf(filename)


@lru_cache(maxsize=3)
def source(filename: str) -> Library:
    lib = Library()
    lib.add(filename, allowed_pdf(filename))
    if not lib.papers:
        raise ReviewError("No readable pages in this paper.")
    lib.index()
    return lib


@mcp.tool(annotations=READ_ONLY)
def list_public_papers() -> list[dict]:
    """List the public PDFs available for review, with exact filenames, languages and bylines."""
    return [
        {"file": name, **{k: v for k, v in row.items() if k != "sha256"}}
        for name, row in CATALOG.items()
        if LIMIT_TO is None or name == LIMIT_TO
    ]


@mcp.tool(annotations=READ_ONLY)
def search_public_paper(filename: str, query: Query) -> dict:
    """Retrieve three leads from one catalog PDF. Search in its language. Leads are unverified."""
    lib = source(filename)
    return {"retrieval": lib.retrieval, "hits": lib.search(query, 3), "warnings": lib.warnings}


@mcp.tool(annotations=READ_ONLY)
def verify_public_claim(filename: str, claim: Query) -> dict:
    """Check one English sentence against ONE named public PDF. Repeat for each source or revision."""
    lib = source(filename)
    paper = lib.papers[0]
    if paper.language != "en":
        raise ReviewError("Use search_public_paper for Chinese documents. Audits need English.")
    rows = claims(claim, lib.papers)
    if len(rows) != 1 or rows[0]["raw"] != claim.strip() or not re.search(r"[.!?]$", claim.strip()):
        raise ReviewError("Use one complete English sentence with punctuation.")
    row = rows[0]
    result = audit_claim(lib, row["query"], [0], row["unresolved"])
    return {
        "source": paper.model_dump(),
        "claim": claim,
        "finding": result["finding"],
        "supported": result["yes"],
        "reason": result["reason"],
        "evidence": [
            {"page": e["page"], "quote": e["quote"], "relation": e["kind"]}
            for e in result["evidence"]
        ],
        "warnings": lib.warnings,
    }


@mcp.tool(annotations=READ_ONLY)
def confirm_public_quote(filename: str, page: Annotated[int, Field(ge=1)], quote: Query) -> dict:
    """Reopen an English PDF page and match a complete quotation. This checks text, not meaning."""
    pdf = PdfReader(BytesIO(allowed_pdf(filename)))
    if page > len(pdf.pages) or CATALOG[filename]["language"] != "en":
        raise ReviewError("Choose an existing 1-based PDF page in an English paper.")
    text = clean(pdf.pages[page - 1].extract_text())
    return {
        "file": filename,
        "page": page,
        "sha256": CATALOG[filename]["sha256"],
        "matched": whole_quote(clean(quote), text),
    }


if __name__ == "__main__":
    mcp.run(transport="stdio")
