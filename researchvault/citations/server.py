"""Loopback workspace. Saving a named reference library is explicit."""

import json
import sqlite3
from pathlib import Path

from starlette.applications import Starlette
from starlette.concurrency import run_in_threadpool
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.middleware.trustedhost import TrustedHostMiddleware
from starlette.responses import JSONResponse, Response, StreamingResponse
from starlette.routing import Mount, Route
from starlette.staticfiles import StaticFiles

from . import library as store
from .audit import (
    EXAMPLE,
    Library,
    ModelError,
    Paper,
    ReviewError,
    audit_claim,
    correction,
    extract_answer,
)
from .collection import CATALOG, CHALLENGE, public_pdf
from .data import NUMBER, calculate, read_table
from .manuscript import (
    BIB,
    STYLES,
    claims,
    export_tex,
    export_word,
    group_ids,
    layout,
    read_draft,
    render,
    revise,
)

ORIGIN = "http://127.0.0.1:8766"


def event(**values):
    return json.dumps(values) + "\n"


def prepare(files):
    lib = Library()
    for name, data in files:
        if name in lib.uploads:
            raise ReviewError("Each paper must have a unique filename.")
        lib.add(name, data)
        lib.uploads[name] = data
    lib.index()
    return lib


def description(lib):
    return {
        "session": store.remember(lib),
        "retrieval": lib.retrieval,
        "papers": [p.model_dump() for p in lib.papers],
        "warnings": lib.warnings,
    }


def review(text, files, bib, library=None, cursor=None):
    try:
        if library is None:
            library = prepare(files)
        if library.chinese_chunks and not library.passages:
            raise ReviewError(
                "Use Search or Ask Spark for Chinese papers. Manuscript review needs English PDFs."
            )
        rows = claims(text, library.papers, bib)
        warnings = list(library.warnings)
        if library.chinese_chunks:
            warnings.append("Only English papers were used for manuscript review.")
        yield event(
            papers=[p.model_dump() for p in library.papers],
            warnings=warnings,
            retrieval=library.english_mode,
        )
        if cursor is not None:
            rows = [
                r
                for r in rows
                if r["start"] <= cursor <= r["end"] and r["raw"].endswith((".", "!", "?"))
            ]
        for n, row in enumerate(rows, 1):
            yield event(progress=f"Checking claim {n} of {len(rows)}", total=len(rows))
            result = audit_claim(library, row["query"], row["existing"], row["unresolved"])
            row.update(result)
            row["numbers"] = [m[0] for m in NUMBER.finditer(row["query"])]
            row["correction"] = None
            if cursor is None and not row["yes"] and row["evidence"]:
                try:
                    row["correction"] = correction(library, row)
                except ModelError:
                    row["correction_error"] = "Spark could not verify a revision for this claim."
            if cursor is not None and row["proposals"]:
                ids = tuple(row["proposals"])
                row["label"] = render(library.papers, [ids], "APA 7")[0][ids]
            yield event(row=row)
        yield event(done=True)
    except ReviewError as exc:
        yield event(error=str(exc))
    except (OSError, ValueError, KeyError, TypeError, IndexError):
        yield event(error="Review interrupted. Check your files and the local model, then retry.")


def format_copy(payload, original):
    papers = [Paper.model_validate(p) for p in payload["papers"]]
    text = payload["text"]
    bib = payload.get("bib", "")
    rows = claims(text, papers, bib)
    accepted = payload["accepted"]
    if any(
        i is not None
        and (not isinstance(i, int) or i < 0 or i >= len(papers) or not papers[i].ready)
        for item in accepted
        for i in group_ids(item)
    ):
        raise ReviewError("Check the chosen references.")
    replacements = payload.get("replacements")
    if replacements is not None and any(
        r is not None and (not isinstance(r, str) or not r.strip() or "\n" in r)
        for r in replacements
    ):
        raise ReviewError("Check the proposed revisions.")
    result = layout(text, papers, rows, accepted, payload["style"], replacements)
    ext = payload.get("export")
    if not ext:
        return JSONResponse(result)
    if ext == ".docx":
        data = export_word(original, text, result["changes"], result["entries"])
    elif ext == ".tex":
        if not bib and any(r["markers"] for r in rows):
            raise ReviewError("Include the original .bib file to preserve existing TeX references.")
        data = export_tex(text, bib, rows, accepted, papers, replacements)
    else:
        draft = revise(text, result["changes"])
        if result["entries"]:
            title = "Additional references" if BIB.search(text) else "References"
            draft += "\n\n" + title + "\n\n" + "\n\n".join(result["entries"]) + "\n"
        data = draft.encode()
    return Response(data, media_type="application/octet-stream")


async def api(request):
    try:
        if (
            request.headers.get("origin") != request.app.state.origin
            or request.headers.get("x-rv") != "local"
        ):
            return JSONResponse({"error": "Local requests only."}, 403)
        if not 0 < int(request.headers.get("content-length", "0")) <= 100_000_000:
            raise ReviewError("Choose files totaling less than 100 MB.")
        async with request.form(max_files=102, max_part_size=2_000_000) as form:
            action = request.path_params["action"]
            if action == "public":
                name = form["name"]
                if name not in CATALOG:
                    raise ReviewError("Choose an available public paper.")
                data = await run_in_threadpool(public_pdf, name)
                return Response(data, media_type="application/pdf")
            if request.app.state.judge and action in {"libraries", "open", "save", "delete", "pdf"}:
                raise ReviewError("Saved libraries are unavailable during judging.")
            if action == "release":
                store.release(form["session"])
                return JSONResponse({"released": True})
            if action == "libraries":
                return JSONResponse(await run_in_threadpool(store.list_saved))
            if action == "save":
                lib = store.current(form["session"])
                if not lib.uploads:
                    raise ReviewError("Open PDFs to save a new library.")
                key = await run_in_threadpool(store.save, form["name"], lib, lib.uploads)
                return JSONResponse({"id": key})
            if action == "open":
                lib = await run_in_threadpool(store.load, form["id"])
                return JSONResponse(description(lib))
            if action == "delete":
                await run_in_threadpool(store.delete, form["id"])
                return JSONResponse({"deleted": True})
            if action == "pdf":
                blob = await run_in_threadpool(store.pdf, form["id"], form["name"])
                return Response(blob, media_type="application/pdf")
            if action == "index":
                files = [(Path(f.filename).name, await f.read()) for f in form.getlist("papers")]
                if not 1 <= len(files) <= 100:
                    raise ReviewError("Choose 1 to 100 searchable PDFs.")
                lib = await run_in_threadpool(prepare, files)
                return JSONResponse(description(lib))
            if action in {"search", "ask"}:
                lib = store.current(form["session"])
                hits = await run_in_threadpool(lib.search, form["query"])
                result = {"retrieval": lib.search_mode(form["query"]), "hits": hits}
                if action == "ask":
                    result["answer"] = await run_in_threadpool(extract_answer, form["query"], hits)
                return JSONResponse(result)
            if action == "data":
                f = form["dataset"]
                table = await run_in_threadpool(
                    read_table, f.filename, await f.read(), form.get("sheet", "")
                )
                if "settings" in form:
                    result = await run_in_threadpool(calculate, table, json.loads(form["settings"]))
                    return JSONResponse(result)
                return JSONResponse(table[0])
            if action == "read":
                draft = form["draft"]
                text = await run_in_threadpool(read_draft, draft.filename, await draft.read())
                return JSONResponse({"text": text})
            if action == "format":
                data = await form["draft"].read() if "draft" in form else None
                return await run_in_threadpool(format_copy, json.loads(form["payload"]), data)
            if action == "review":
                text = form["text"].replace("\r\n", "\n")
                if not text.strip() or len(text) > 120000:
                    raise ReviewError("Enter a manuscript with up to 120,000 characters.")
                files = [(Path(f.filename).name, await f.read()) for f in form.getlist("papers")]
                lib = store.current(form["session"]) if form.get("session") else None
                if not files and lib is None and form.get("dataOnly") == "true":
                    lib = Library()
                if (not files and lib is None) or len(files) > 100:
                    raise ReviewError("Choose 1 to 100 searchable PDFs.")
                return StreamingResponse(
                    review(
                        text,
                        files,
                        form.get("bib", ""),
                        lib,
                        int(form["cursor"]) if "cursor" in form else None,
                    ),
                    media_type="application/x-ndjson",
                )
    except ReviewError as exc:
        return JSONResponse({"error": str(exc)}, 400)
    except (sqlite3.Error, OSError):
        return JSONResponse(
            {
                "error": "Unable to access local storage. Check permissions and available disk space."
            },
            503,
        )
    except (ValueError, KeyError, TypeError, IndexError, AttributeError):
        return JSONResponse(
            {"error": "Unable to read the input. Check the file format and try again."}, 400
        )
    return Response(status_code=404)


async def sample(request):
    return JSONResponse(
        {
            "text": (EXAMPLE / "manuscript.md").read_text(),
            "names": sorted(f.name for f in (EXAMPLE / "papers").glob("*.pdf")),
            "styles": list(STYLES),
            "search": True,
            "chinese": True,
            "judge": request.app.state.judge,
            "challenge": CHALLENGE,
            "collection": [
                {"file": name, "title": record["title"], "year": record["year"]}
                for name, record in CATALOG.items()
            ],
        }
    )


app = Starlette(
    routes=[
        Route("/api/{action}", api, methods=["POST"]),
        Route("/example", sample),
        Mount("/papers", app=StaticFiles(directory=EXAMPLE / "papers")),
        Mount("/", app=StaticFiles(directory=Path(__file__).parent / "web", html=True)),
    ]
)
app.state.origin = ORIGIN
app.state.judge = False
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1"])


async def privacy(request, call_next):
    response = await call_next(request)
    response.headers.update(
        {
            "Cache-Control": "no-store",
            "Content-Security-Policy": "default-src 'self'; frame-ancestors 'none'; form-action 'none'; object-src 'none'; base-uri 'none'",
            "X-Content-Type-Options": "nosniff",
            "Referrer-Policy": "no-referrer",
        }
    )
    return response


app.add_middleware(BaseHTTPMiddleware, dispatch=privacy)
