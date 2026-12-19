"""Local browser workspace with an optional approved cloud edit of fictional excerpts."""

import asyncio
import http.client
import secrets
import time
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlsplit

import uvicorn
from starlette.applications import Starlette
from starlette.concurrency import run_in_threadpool
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.middleware.trustedhost import TrustedHostMiddleware
from starlette.requests import Request
from starlette.responses import FileResponse, JSONResponse
from starlette.routing import Route

from . import astudio, cloud, cohort, spark
from .masking import TOKEN, Review, seal, unseal

HERE = Path(__file__).parent
ORIGIN = "http://127.0.0.1:8765"


@dataclass
class Grant:
    masked: str
    owner: str
    expires: float
    read: bool = False
    edit: str | None = None
    for_astudio: bool = False


grants: dict[str, Grant] = {}
previews: dict[str, tuple[str, float]] = {}
cloud_busy = False


async def cloud_request(action, data):
    global cloud_busy
    if action == "cloud-cancel":
        previews.pop(field(data, "ticket", 100))
        return {"cancelled": True}
    analysis = action.startswith("cohort-")
    if analysis:
        prompt = cohort.prompt(data["rows"])
    elif action == "cloud-preview":
        review = Review.model_validate(data["review"])
        masked, _ = review.prepare()
        if masked != data["masked"]:
            raise ValueError()
        if spark.rules(masked):
            return JSONResponse(
                {"error": "Mask the remaining contact, date, age or ID before sending."}, 400
            )
        prompt = cloud.prompt(masked)
    else:
        masked = field(data, "masked", 8000)
        prompt = cloud.prompt(masked)

    digest = cloud.prompt_digest(prompt)
    if action.endswith("-preview"):
        if len(previews) >= 50:
            raise ValueError()
        ticket = secrets.token_urlsafe(32)
        previews[ticket] = (digest, time.monotonic() + 180)
        asyncio.get_running_loop().call_later(180, previews.pop, ticket, None)
        return {
            "ticket": ticket,
            "provider": cloud.PROVIDER,
            "model": cloud.MODEL,
            "prompt": prompt,
        }

    expected, expiry = previews.pop(field(data, "ticket", 100))
    if data.get("approved") is not True or time.monotonic() >= expiry or digest != expected:
        raise ValueError()
    if cloud_busy:
        return JSONResponse(
            {"error": "A cloud request is in progress. Review again when it finishes."}, 409
        )
    key = None
    cloud_busy = True
    started = time.monotonic()
    try:
        if analysis:
            result = await asyncio.wait_for(cloud.run_prompt(prompt), timeout=80)
            if not result.strip():
                raise ValueError()
            return {"analysis": result, "model": cloud.MODEL}
        key = secrets.token_urlsafe(32)
        g = Grant(masked, secrets.token_urlsafe(32), time.monotonic() + 90)
        grants[key] = g
        await asyncio.wait_for(cloud.handoff(key, expected), timeout=80)
        if not g.edit:
            raise ValueError()
        return {
            "edit": g.edit,
            "changes": cloud.changes(masked, g.edit),
            "seconds": round(time.monotonic() - started, 1),
            "provider": cloud.PROVIDER,
            "model": cloud.MODEL,
        }
    except (OSError, ValueError, TypeError, RuntimeError, ExceptionGroup, KeyError, IndexError):
        # CLI and MCP errors can include excerpts. Never pass their raw output to the browser.
        return JSONResponse(
            {
                "error": "No usable cloud reply. Check the network and Codex sign-in. No automatic resend."
            },
            502,
        )
    finally:
        if key is not None:
            grants.pop(key, None)
        cloud_busy = False


def discard(key):
    grant = grants.pop(key, None)
    if grant and grant.for_astudio:
        astudio.clear(key)


def expire():
    for key, g in list(grants.items()):
        if g.expires <= time.monotonic():
            discard(key)


def exchange(key, action, data):
    g = grants.get(key)
    if g is None:
        raise ValueError()
    if action == "read" and not g.read and not data:
        g.read = True
        return {"masked": g.masked}
    if action == "submit" and g.read and g.edit is None and set(data) == {"edit"}:
        edit = field(data, "edit", 8000)
        if g.for_astudio:
            if TOKEN.findall(edit) != TOKEN.findall(g.masked):
                raise ValueError()
            astudio.clear(key)
        g.edit = edit
        return {"receipt": "Received for local review"}
    raise ValueError()


def field(data, name, limit=4000):
    val = data.get(name)
    if not isinstance(val, str) or not val.strip() or len(val) > limit:
        raise ValueError()
    return val


def proposals(note):
    findings = spark.scan(note)
    # Keep distinct overlapping candidates visible for manual resolution.
    options = findings + spark.rules(note)
    values = {}
    for item in options:
        values[item.text] = item
    return [m.model_dump() for m in values.values()]


async def local(action, data):
    if action in {"cloud-preview", "cloud-cancel", "cloud-send", "cohort-preview", "cohort-send"}:
        return await cloud_request(action, data)
    if action == "cohort-summary":
        return cohort.summarize(data["rows"])
    if action in ("scan", "cohort-classify"):
        note = field(data, "note")
        try:
            if action == "cohort-classify":
                return await run_in_threadpool(cohort.classify, note)
            matches = await run_in_threadpool(proposals, note)
        except (OSError, ValueError, KeyError, IndexError, TypeError, http.client.HTTPException):
            return JSONResponse(
                {
                    "error": "Spark did not return a valid scan. Check the local model or shorten the note. No copy was released."
                },
                503,
            )
        return {"matches": matches}
    if action == "prepare":
        review = Review.model_validate(data)
        return {"masked": review.prepare()[0], "revision": review.revision}
    if action == "unlock":
        review = await run_in_threadpool(
            unseal, field(data, "blob", 400000), field(data, "password", 256)
        )
        return review.model_dump()
    if action in ("approve", "approve-astudio", "restore", "save"):
        review = Review.model_validate(data["review"])
        masked = review.prepare()[0]
        if masked != data["masked"]:
            raise ValueError()
        if action == "save":
            return {"blob": await run_in_threadpool(seal, review, field(data, "password", 256))}
        if action == "restore":
            return {"text": review.restore(field(data, "edit", 8000))}
        if data.get("approved") is not True or len(grants) >= 20:
            raise ValueError()
        key = secrets.token_urlsafe(32)
        owner = secrets.token_urlsafe(32)
        for_astudio = action == "approve-astudio"
        if for_astudio:
            if spark.rules(masked):
                return JSONResponse(
                    {"error": "Mask remaining contact details, dates, ages and IDs first."}, 400
                )
            if any(g.for_astudio and g.edit is None for g in grants.values()):
                return JSONResponse(
                    {"error": "Collect or revoke the previous AStudio handoff first."}, 409
                )
            try:
                astudio.publish(key, urlsplit(ORIGIN).port)
            except (OSError, ValueError, KeyError, TypeError):
                return JSONResponse(
                    {
                        "error": "Cannot approve this handoff. Check for a pending AStudio exchange in another workspace."
                    },
                    409,
                )
        grants[key] = Grant(
            masked, owner, time.monotonic() + astudio.LIFETIME, for_astudio=for_astudio
        )
        asyncio.get_running_loop().call_later(astudio.LIFETIME, discard, key)
        return {"grant": key, "owner": owner}
    if action in ("collect", "revoke"):
        key = field(data, "grant", 100)
        g = grants.get(key)
        if g is None or not secrets.compare_digest(g.owner, field(data, "owner", 100)):
            raise ValueError()
        if action == "revoke" or g.edit is not None:
            discard(key)
        return {"edit": g.edit if action == "collect" else None}
    raise ValueError()


async def api(request: Request):
    try:
        if request.headers.get("content-type") != "application/json":
            raise ValueError()
        if int(request.headers.get("content-length", "0")) not in range(1, 500001):
            raise ValueError()
        data = await request.json()
        if not isinstance(data, dict):
            raise TypeError()
        action = request.path_params["action"]
        expire()
        if request.url.path.startswith("/exchange/"):
            auth = request.headers.get("authorization", "")
            if not auth.startswith("Bearer "):
                raise ValueError()
            result = exchange(auth[7:], action, data)
        else:
            if request.headers.get("origin") != ORIGIN or request.headers.get("x-rv") != "local":
                raise ValueError()
            result = await local(action, data)
        return result if isinstance(result, JSONResponse) else JSONResponse(result)
    except (ValueError, KeyError, TypeError, RecursionError):
        return JSONResponse({"error": "Request rejected. Verify the input and approval."}, 400)


async def asset(request):
    name = request.path_params.get("name", "index.html")
    if name not in (
        "index.html",
        "style.css",
        "app.js",
        "icon.svg",
        "cohort.html",
        "cohort.js",
        "cohort.css",
    ):
        return JSONResponse({}, 404)
    return FileResponse(HERE / "web" / name)


app = Starlette(
    routes=[
        Route("/local/{action}", api, methods=["POST"]),
        Route("/exchange/{action}", api, methods=["POST"]),
        Route("/", asset),
        Route("/{name}", asset),
    ]
)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1"])


async def headers(request, call_next):
    res = await call_next(request)
    res.headers.update(
        {
            "Content-Security-Policy": "default-src 'self'; frame-ancestors 'none'; form-action 'none'; object-src 'none'; base-uri 'none'",
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
            "Referrer-Policy": "no-referrer",
        }
    )
    return res


app.add_middleware(BaseHTTPMiddleware, dispatch=headers)

if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8765, access_log=False, log_level="warning")
