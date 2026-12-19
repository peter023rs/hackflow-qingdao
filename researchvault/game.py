"""LocalMind and Protocol Zero use bundled fictional cases for review and analysis."""

import json
import secrets
import sqlite3
import struct
import subprocess
import sys
import zlib
from contextlib import closing
from functools import lru_cache
from pathlib import Path

import httpx
import uvicorn
from starlette.applications import Starlette
from starlette.concurrency import run_in_threadpool
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.middleware.trustedhost import TrustedHostMiddleware
from starlette.responses import FileResponse, JSONResponse, Response, StreamingResponse
from starlette.routing import Mount, Route
from starlette.staticfiles import StaticFiles

from rv_visual import game as science

from . import judge, venue, venue_speech
from .app import ORIGIN as PRIVACY
from .app import field, headers
from .citations import library, vectors
from .citations.audit import EXAMPLE, extract_answer
from .citations.bridge import example_library
from .citations.manuscript import claims
from .citations.server import ORIGIN as CITATIONS
from .citations.server import prepare
from .masking import Review
from .spark import PORT as SPARK_PORT

ROOT = Path(__file__).resolve().parents[1] / "game"
FIXTURES = ROOT / "fixtures"
CASE = json.loads((FIXTURES / "case.json").read_text(encoding="utf8"))
PORT = 8767
ORIGIN = f"http://127.0.0.1:{PORT}"
PAPERS = ("Lin-2025.pdf", "Reed-2024.pdf")
SCIENCE = science.Jobs(str(SPARK_PORT))


def papers():
    return [(name, (ROOT / "public" / "papers" / name).read_bytes()) for name in PAPERS]


@lru_cache(maxsize=1)
def demo_snapshot():
    """Use the citation workspace's real storage format, isolated from saved research."""
    lib = prepare(papers())
    with closing(sqlite3.connect(":memory:")) as db:
        library.initialize(db)
        with db:
            library.insert_library(db, "RV-481", "Protocol Zero", lib, lib.uploads)
        db.execute("PRAGMA query_only=ON")
        key, name, index = db.execute("SELECT id, name, idx FROM libraries").fetchone()
        sizes = dict(db.execute("SELECT name, length(pdf) FROM papers"))
        embedding = db.execute("SELECT vectors FROM embeddings").fetchone()
        schema = dict(db.execute("SELECT name, sql FROM sqlite_schema WHERE type='table'"))
    decoded = json.loads(zlib.decompress(index))
    documents = [{**p, "bytes": sizes[p["file"]]} for p in decoded["papers"]]
    passages = []
    for i, (paper, page, text, keywords) in enumerate(decoded["passages"]):
        values = ()
        if embedding:
            values = struct.unpack_from(f"<{vectors.DIMENSIONS}f", embedding[0], i * vectors.WIDTH)
        passages.append(
            {"paper": paper, "page": page, "text": text, "terms": keywords, "vector": values}
        )
    queries = claims("\n\n".join(CASE["claims"]), lib.papers)
    rankings = []
    for row in queries:
        results = [
            {"paper": hit["paper"], "score": score, "overlap": overlap}
            for score, overlap, hit in lib.ranked(row["query"], row["existing"])
        ]
        rankings.append(sorted(results, key=lambda r: r["score"], reverse=True))
    return {
        "library": {"id": key, "name": name, "indexBytes": len(index)},
        "papers": documents,
        "passages": passages,
        "retrieval": lib.retrieval,
        "rankings": rankings,
        "vectorBytes": len(embedding[0]) if embedding else 0,
        "schema": schema,
    }


def saved_counts():
    """Optional presentation-safe totals. Do not create, load or name any saved library."""
    path = library.database_path()
    if not path.is_file():
        return {"libraries": 0, "papers": 0, "bytes": 0}
    with closing(sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True)) as db:
        count, files, size = db.execute(
            "SELECT (SELECT count(*) FROM libraries), count(*), coalesce(sum(length(pdf)),0) FROM papers"
        ).fetchone()
    return {"libraries": count, "papers": files, "bytes": size}


async def workspace(origin, path, **options):
    async with httpx.AsyncClient(trust_env=False, timeout=180) as client:
        result = await client.post(
            origin + path, headers={"origin": origin, "x-rv": "local"}, **options
        )
        result.raise_for_status()
        return result


def parse_audit(stream):
    rows = []
    papers = []
    done = False
    for line in stream.splitlines():
        event = json.loads(line)
        if "error" in event:
            raise ValueError()
        if "papers" in event:
            papers = event["papers"]
        if "row" in event:
            rows.append(event["row"])
        done = event.get("done", False)
    if not done or not papers or [r["raw"] for r in rows] != CASE["claims"]:
        raise ValueError()
    return {"rows": rows, "papers": papers}


@lru_cache(maxsize=1)
def recorded_audit():
    return parse_audit((FIXTURES / "review.ndjson").read_text(encoding="utf8"))


def booth_example():
    # Never consult the MCP operator's selected library during a public demo.
    query = "What percentage of rainfall did green roofs retain during small storms?"
    return {"answer": extract_answer(query, example_library().search(query))}


async def booth_paper(request):
    return FileResponse(EXAMPLE / "papers" / "Vega-2024.pdf", media_type="application/pdf")


def open_astudio():
    if sys.platform == "darwin":
        for folder in (Path.home() / "Applications", Path("/Applications")):
            app_path = folder / "AStudio.app"
            if app_path.is_dir():
                return subprocess.run(["/usr/bin/open", str(app_path)], check=False).returncode == 0
    return False


async def mission(action, data):
    if action == "judge":
        return await run_in_threadpool(judge.respond, data)
    if action == "judge-example" and not data:
        return await run_in_threadpool(booth_example)
    if action == "open-astudio" and data == {"open": "desktop"}:
        return {"opened": await run_in_threadpool(open_astudio)}
    if action == "venue":
        reply = await run_in_threadpool(venue.respond, data, recorded_audit()["rows"][1])
        if reply["local"] and data.get("spoken", True):
            token = venue_speech.issue(
                data.get("visitor") or data["speaker"],
                data["language"],
                reply["line"],
                local_audio=data.get("spoken", False),
            )
            if token:
                reply["speech"] = token
        return reply
    if action == "inspect" and not data:
        return await run_in_threadpool(demo_snapshot)
    if action == "saved-counts" and data == {"totals": True}:
        return await run_in_threadpool(saved_counts)
    replay = data.get("replay") is True
    if action == "scan":
        if replay:
            return json.loads((FIXTURES / "scan.json").read_bytes())
        return (await workspace(PRIVACY, "/local/scan", json={"note": CASE["note"]})).json()
    if action == "audit":
        if replay:
            return recorded_audit()
        result = await workspace(
            CITATIONS,
            "/api/review",
            data={"text": "\n\n".join(CASE["claims"])},
            files=[("papers", (name, pdf, "application/pdf")) for name, pdf in papers()],
        )
        return parse_audit(result.text)

    # Reconstruct the fixed case on the server. No caller-supplied note or prompt.
    if action == "prepare" and set(data["selected"]) != {m["text"] for m in CASE["identifiers"]}:
        raise ValueError()
    review = Review(
        note=CASE["note"],
        matches=CASE["identifiers"],
        **({} if action == "prepare" else {"revision": data["revision"]}),
    )
    masked, _ = review.prepare()
    if action == "prepare":
        return {"revision": review.revision, "masked": masked}
    if action == "restore":
        return {"text": review.restore(field(data, "edit", 8000))}
    if replay or data["masked"] != masked:
        raise ValueError()
    if action == "cloud-preview":
        payload = {"review": review.model_dump(), "masked": masked}
    elif action == "cloud-cancel":
        payload = {"ticket": data["ticket"]}
    elif action == "cloud-send" and data.get("approved") is True:
        payload = {"ticket": data["ticket"], "masked": masked, "approved": True}
    else:
        raise ValueError()
    return (await workspace(PRIVACY, "/local/" + action, json=payload)).json()


def scientific_request(request, operation, data):
    # Reuse the harness's fixed case and confirmation gate. Uploads stay in the workbench.
    if operation not in science.REQUEST:
        raise ValueError()
    owner = request.cookies.get("rv_science")
    if not owner and operation != "run":
        raise science.Refused(403)
    session = owner or secrets.token_urlsafe()
    response = JSONResponse(SCIENCE.call(session, operation, data))
    if not owner:
        response.set_cookie("rv_science", session, path="/mission", httponly=True, samesite="strict")
    return response


async def api(request):
    if request.headers.get("origin") != ORIGIN or request.headers.get("x-rv") != "local":
        return JSONResponse({"error": "Local requests only"}, 403)
    try:
        if request.headers.get("content-type") != "application/json" or not (
            0 < int(request.headers.get("content-length", 0)) <= 32000
        ):
            raise ValueError()
        data = await request.json()
        if not isinstance(data, dict):
            raise TypeError()
        action = request.path_params["action"]
        if action.startswith("scientific-"):
            return scientific_request(request, action.removeprefix("scientific-"), data)
        return JSONResponse(await mission(action, data))
    except science.Refused as exc:
        return JSONResponse({"error": "Scientific analysis request rejected"}, exc.code)
    except (httpx.HTTPError, OSError, sqlite3.Error):
        return JSONResponse({"error": "Workspace unavailable or request rejected"}, 503)
    except (ValueError, TypeError, KeyError, RecursionError):
        return JSONResponse({"error": "Check the case, selection or approval"}, 400)


async def speech(request):
    # Same-origin HTML audio GETs normally omit Origin and custom headers.
    if (
        request.headers.get("origin", ORIGIN) != ORIGIN
        or request.headers.get("sec-fetch-site", "same-origin") != "same-origin"
    ):
        return Response(status_code=403)
    if request.method != "GET" or request.query_params or await request.is_disconnected():
        return Response(status_code=400)
    token = request.path_params["token"]
    audio = await venue_speech.playback(token)
    if audio is None:
        return Response(status_code=404)
    if not audio:
        return Response(status_code=502)
    voice = {"X-Venue-Voice": venue_speech.provider(token)}
    if isinstance(audio, bytes):
        return Response(audio, media_type="audio/mpeg", headers=voice)
    return StreamingResponse(audio, media_type="audio/mpeg", headers=voice)


app = Starlette(
    routes=[
        Route("/mission/{action}", api, methods=["POST"]),
        Route("/papers/Vega-2024.pdf", booth_paper),
        Route("/mission/venue-speech/{token}", speech, methods=["GET"]),
        Mount("/", StaticFiles(directory=ROOT / "dist", html=True, check_dir=False)),
    ]
)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1"])
app.add_middleware(BaseHTTPMiddleware, dispatch=headers)

if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=PORT, access_log=False, log_level="warning")
