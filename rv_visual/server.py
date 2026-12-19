import argparse
import asyncio
import base64
import json
import logging
import os
import re
import secrets
import threading
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import httpx

from . import advice, cloud, extra
from .analysis import analyze, fields, model_for, observed
from .game import REQUEST, Jobs, Refused
from .plots import report
from .tables import QUESTION, Review, examples, load, require

HERE = Path(__file__).parent
SERVICE = "researchvault-scientific"
HOST = "127.0.0.1"


def run_dir():
    root = Path(".rv-scientific/visualization/f3") / secrets.token_hex(10)
    root.mkdir(parents=True)
    examples(root)
    return root


class Session:
    def __init__(self):
        self.until = time.monotonic() + 1800
        self.lock = threading.Lock()
        self.state = {}
        self.running = None

    def cancel(self):
        t = self.running
        if t:
            try:
                t.get_loop().call_soon_threadsafe(t.cancel)
            except RuntimeError:
                pass

    async def handle(self, a, d, server):
        s = self.state
        grant = s.pop("grant", None)
        if a == "clear":
            s.clear()
            return {}
        if a == "cancel":
            return {}
        if a == "advise":
            require(set(d) == {"mode", "approved"})
            return advice.prepare(s, server.adapter, **d)
        if a == "approve":
            require(set(d) == {"ticket", "approved"})
            s["grant"] = grant
            return await advice.send(s, server.adapter, **d)
        if a == "send":
            require(set(d) == {"ticket", "approved"})
            s["grant"] = grant
            return await cloud.approve(s, server.adapter, **d)
        if a == "plan":
            require(set(d) == {"mode"})
            return cloud.prepare(s, server.adapter, **d)
        if a in ("sample", "load", "batch", "reverse"):
            s["file_id"] = secrets.token_urlsafe()
            s["public"] = None
            s.pop("result", None)
            s.pop("table", None)
            if a in ("batch", "reverse"):
                table = extra.public_table(a == "reverse")
                s["public"] = a
            elif a == "sample":
                table = load((server.root / "hardness.csv").read_bytes(), "csv", server.root)
            else:
                table = load(
                    base64.b64decode(d["data"], validate=True),
                    d["fmt"],
                    server.root,
                    d.get("sheet", ""),
                )
            if "sheets" in table:
                return table
            s["table"] = table
            return {
                "fields": [dict(f, group=extra.grouping(f["name"])) for f in fields(table)],
                "suspect": table["suspect"],
                "count": len(table["lines"]),
                "question": QUESTION
                if a == "sample"
                else extra.PUBLIC_QUESTION
                if s["public"]
                else "",
            }
        if a == "statistics":
            s.pop("result", None)
            result = extra.calculate(s["table"], d)
            if result["review"]:
                return {"result": result}
            result["focus"] = next(iter(result["charts"]))
            s.update(result=result, revision=secrets.token_urlsafe())
            return {"result": result, "revision": s["revision"]}
        if a == "analyze":
            s.pop("result", None)
            require(
                "table" in s
                and set(d) == {"question", "unit", "choices", "engine", "exclude"}
                and d["engine"] in ("rules", "8080", "18088"),
                "请重新导入数据并检查模式",
            )
            self.running = asyncio.current_task()
            try:
                async with asyncio.timeout(110):
                    result = await observed(
                        server.root, "web", d["engine"], analyze(s["table"], **d)
                    )
            finally:
                self.running = None
            if not result["review"]:
                q = d["question"]
                result["focus"] = (
                    "histogram" if "误差分布" in q else "scatter" if "散点" in q else "residual"
                )
                s.update(result=result, revision=secrets.token_urlsafe())
                return {"result": result, "revision": s["revision"]}
            return {"result": result}
        if a in ("preview", "save"):
            require(
                "result" in s
                and d["revision"] == s["revision"]
                and d["chart"] in s["result"]["charts"],
                "请重新复算",
            )
            require(
                a == "preview"
                or d.get("permission") == "save_local"
                and s.pop("preview", None) == (s["revision"], d["chart"]),
                "请先预览并确认本地保存",
            )
            if a == "preview":
                s["preview"] = (s["revision"], d["chart"])
            return {
                "html": report(s["result"])
                if s["result"]["task"] == "paired_error"
                else extra.extra_report(s["result"]),
                "config": extra.configuration(s["result"], d["chart"]),
                "svg": s["result"]["charts"][d["chart"]],
            }
        raise Refused(400)


class Server(ThreadingHTTPServer):
    allow_reuse_address = False

    def __init__(
        self,
        port,
        handler,
        engine="rules",
        adapter=None,
        secret=None,
        factory=model_for,
    ):
        super().__init__((HOST, port), handler)
        self.origin = f"http://{HOST}:{self.server_port}"
        self.engine = engine
        self.adapter = adapter or cloud.Adapter()
        self.secret = secret
        self.jobs = Jobs(engine, factory)
        self.sessions = {}
        self.guard = threading.Lock()
        self.root = None

    def service_actions(self):
        self.jobs.sweep()
        with self.guard:
            self.sessions = {k: v for k, v in self.sessions.items() if v.until > time.monotonic()}

    def session(self):
        with self.guard:
            if len(self.sessions) >= 32:
                raise Refused(503)
            key = secrets.token_urlsafe()
            self.sessions[key] = Session()
            return key

    def handle_error(self, *args):
        logging.getLogger(__name__).warning("transport_error")


class Handler(BaseHTTPRequestHandler):
    timeout = 12

    def log_message(self, *args):
        pass

    def answer(self, body, code=200, kind="application/json", cookie=None):
        if isinstance(body, dict):
            body = json.dumps(body, ensure_ascii=False, allow_nan=False)
        if isinstance(body, str):
            body = body.encode()
        self.send_response(code)
        self.send_header("Content-Type", kind + "; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
        )
        if cookie:
            self.send_header("Set-Cookie", cookie + "; HttpOnly; SameSite=Strict; Path=/")
        self.end_headers()
        self.wfile.write(body)

    def host(self):
        return self.headers.get_all("Host") == [self.server.origin[7:]]

    def do_GET(self):
        s = self.server
        if not self.host():
            return self.answer({}, 403)
        if self.path == "/health":
            return self.answer(
                {
                    "service": SERVICE,
                    "version": "1",
                    "backend": s.engine,
                    "ready": True,
                    "planning": "https" if s.adapter.live else "mock",
                }
            )
        if self.path == "/":
            try:
                key = s.session()
            except Refused:
                return self.answer({}, 503)
            html = (
                (HERE / "index.html")
                .read_text(encoding="utf8")
                .replace("@TOKEN@", key)
                .replace("@ENGINE@", "rules" if s.engine == "mock" else s.engine)
                .replace("@CLOUD@", "显式 HTTPS" if s.adapter.live else "模拟云端")
            )
            return self.answer(html, kind="text/html")
        if self.path in ("/app.js", "/style.css"):
            return self.answer(
                (HERE / self.path[1:]).read_bytes(),
                kind="text/css" if self.path.endswith("css") else "text/javascript",
            )
        self.answer({}, 404)

    def body(self, limit=32000):
        if (
            not self.host()
            or self.headers.get_all("Origin") != [self.server.origin]
            or self.headers.get_all("x-rv") != ["local"]
        ):
            raise Refused(403)
        if (
            self.headers.get("Content-Type") != "application/json"
            or self.headers.get("Transfer-Encoding")
            or len(self.headers.get_all("Content-Length", [])) != 1
        ):
            raise Refused(400)
        size = int(self.headers["Content-Length"])
        if not 1 <= size <= limit:
            raise Refused(400)
        obj = json.loads(self.rfile.read(size), object_pairs_hook=cloud.unique)
        if not isinstance(obj, dict):
            raise Refused(400)
        return obj

    def post(self):
        s = self.server
        d = self.body(5500000 if self.path == "/api/load" else 32000)
        action = self.path.split("/")[-1]
        if action in REQUEST and self.path == "/api/v1/demo/" + action:
            owner = self.headers.get("X-Game-Session", "")
            if (
                not s.secret
                or not secrets.compare_digest(
                    self.headers.get("Authorization", ""), "Bearer " + s.secret
                )
                or not re.fullmatch("[A-Za-z0-9_-]{32,64}", owner)
            ):
                raise Refused(403)
            return s.jobs.call(owner, action, d)
        key = self.headers.get("X-Session")
        session = s.sessions.get(key)
        if not session or session.until <= time.monotonic() or self.path != "/api/" + action:
            raise Refused(403)
        if action in ("cancel", "clear"):
            session.cancel()
        with session.lock:
            if s.sessions.get(key) is not session:
                raise Refused(403)
            if action == "clear":
                s.sessions.pop(key, None)
            try:
                out = asyncio.run(session.handle(action, d, s))
            except Review as e:
                return {"error": str(e), "sent": session.state.get("sent", "未外发")}
            return dict(out, sent=session.state.get("sent", "未外发"))

    def do_POST(self):
        try:
            body = self.post()
            self.answer(
                body,
                400 if "error" in body and body["error"] and "version" not in body else 200,
            )
        except Refused as e:
            self.answer({}, e.code)
        except (KeyError, ValueError, TypeError):
            self.answer({"error": "参数或数据格式有误"}, 400)
        except (Exception, asyncio.CancelledError):  # noqa: BLE001 - sanitize the HTTP boundary
            self.answer(
                {"error": "操作取消、超时或模型响应异常，请重试或显式选择本地规则"},
                503,
            )


def selfcheck(backend, root):
    from .game import demo

    result, _ = asyncio.run(observed(root, "check", backend, demo(backend)))
    m = result.metrics
    require(
        m.n == 3 and m.mae == 2 and abs(m.r2 - 0.93) < 1e-10 and not result.claim_check.matches,
        "样例复算错误",
    )
    print(root, m, flush=True)


def main(argv=None):
    parser = argparse.ArgumentParser()
    parser.add_argument("--backend", choices=["rules", "8080", "18088"], default="rules")
    parser.add_argument("--port", type=int, default=8768)
    for flag in ("check", "health-only", "no-browser", "live-plan"):
        parser.add_argument("--" + flag, action="store_true")
    a = parser.parse_args(argv)
    adapter = cloud.Adapter(a.live_plan)
    secret = os.environ.get("RV_SCI_BRIDGE")
    if secret:
        require(re.fullmatch("[A-Za-z0-9_-]{32,100}", secret), "桥接密钥格式无效")
    try:
        s = Server(a.port, Handler, a.backend, adapter, secret)
    except OSError:
        try:
            with httpx.Client(trust_env=False, timeout=2) as c:
                r = c.get(f"http://{HOST}:{a.port}/health")
                if r.status_code == 200 and r.json() == {
                    "service": SERVICE,
                    "version": "1",
                    "backend": a.backend,
                    "ready": True,
                    "planning": "https" if a.live_plan else "mock",
                }:
                    print("Matching service already running", flush=True)
                    if a.check:
                        selfcheck(a.backend, run_dir())
                    if not a.no_browser and not a.check and not a.health_only:
                        webbrowser.open(f"http://{HOST}:{a.port}/")
                    return
        except (httpx.HTTPError, ValueError):
            raise SystemExit("Port occupied; identity check failed") from None
        raise SystemExit("Port occupied or unavailable; refusing reuse")
    with s:
        s.root = s.jobs.root = run_dir()
        print(s.origin, flush=True)
        if a.check or a.health_only:
            from threading import Thread

            t = Thread(target=s.serve_forever)
            t.start()
            try:
                with httpx.Client(trust_env=False) as c:
                    print(c.get(s.origin + "/health").json())
                if a.check:
                    selfcheck(a.backend, s.root)
            finally:
                s.shutdown()
                t.join()
            return
        if not a.no_browser:
            webbrowser.open(s.origin)
        try:
            s.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
