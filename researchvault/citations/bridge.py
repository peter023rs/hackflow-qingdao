"""Read-only stdio MCP for one library chosen by the operator, never by the model."""

import os
from functools import lru_cache
from typing import Annotated

from mcp.server.fastmcp import FastMCP
from pydantic import Field

from . import library as store
from .audit import EXAMPLE, Library, ReviewError, audit_claim, extract_answer
from .manuscript import claims

mcp = FastMCP("ResearchVault citations", log_level="ERROR")
Query = Annotated[str, Field(min_length=1, max_length=1000)]


@lru_cache(maxsize=1)
def active() -> Library:
    key = os.environ.get("RV_CITATION_LIBRARY")
    if key is not None:
        return store.load(key)
    return example_library()


def example_library():
    lib = Library()
    for pdf in sorted((EXAMPLE / "papers").glob("*.pdf")):
        lib.add(pdf.name, pdf.read_bytes())
    lib.index()
    return lib


def scope(lib, query=""):
    return {
        "example": "RV_CITATION_LIBRARY" not in os.environ,
        "retrieval": lib.search_mode(query),
        "warnings": lib.warnings,
    }


@mcp.tool()
def search_passages(query: Query, limit: Annotated[int, Field(ge=1, le=10)] = 5) -> dict:
    """Find Chinese or English PDF excerpts. In mixed libraries use the source language."""
    lib = active()
    return {**scope(lib, query), "hits": lib.search(query, limit)}


@mcp.tool()
def ask_library(question: Query) -> dict:
    """Ask local Spark for an exact quotation and page. A null answer means no verified quote."""
    lib = active()
    return {**scope(lib, question), "answer": extract_answer(question, lib.search(question))}


@mcp.tool()
def check_claim(claim: Query, cited_file: str | None = None) -> dict:
    """Check one English sentence with local Spark. Give an exact PDF filename for attribution."""
    lib = active()
    if lib.chinese_chunks and not lib.passages:
        raise ReviewError("Use ask_library for Chinese papers. Claim checks need English PDFs.")
    rows = claims(claim, lib.papers)
    if len(rows) != 1 or rows[0]["raw"] != claim.strip():
        raise ReviewError("Use one complete English claim with punctuation.")
    row = rows[0]
    existing = row["existing"]
    if cited_file is not None:
        if row["markers"]:
            raise ReviewError("Use either an inline citation or cited_file, not both.")
        existing = [i for i, paper in enumerate(lib.papers) if paper.file == cited_file]
        if not existing:
            raise ReviewError("The cited filename is outside this library.")
        if lib.papers[existing[0]].language == "zh":
            raise ReviewError("Use ask_library for Chinese papers. Claim checks need English PDFs.")
    result = audit_claim(lib, row["query"], existing, row["unresolved"])
    return {
        **scope(lib),
        "finding": result["finding"],
        "supported": result["yes"],
        "reason": result["reason"],
        "evidence": [
            {
                "source": lib.papers[ev["paper"]].model_dump(),
                "page": ev["page"],
                "quote": ev["quote"],
                "relation": ev["kind"],
            }
            for ev in result["evidence"]
        ],
    }


if __name__ == "__main__":
    mcp.run(transport="stdio")
