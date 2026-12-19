"""Standalone test host. Only ephemeral loopback ports, no team configuration."""

import argparse
import contextlib
import json
import secrets
import subprocess
import threading
from http.cookies import SimpleCookie

import httpx

from .game import REQUEST, Refused, Reply, model_for
from .server import HERE, Handler, Server, run_dir


class Fake:
    async def constrained(self, messages, schema):
        payload = json.loads(messages[-1]["content"])
        if schema.__name__ == "Selection":
            cols = payload["columns"]
            return json.dumps(
                {
                    key: next(i for i, h in cols.items() if marker in h)
                    for key, marker in [("measured", "实测"), ("predicted", "预测")]
                }
            )
        return '{"goal":"error"}' if schema.__name__ == "Intent" else '{"review":false}'


async def simulated(engine):
    if engine != "mock":
        raise ValueError
    return Fake()


class Bridge(Handler):
    def do_GET(self):
        if self.host() and self.path in ("/style.css", "/bridge.js"):
            return self.answer(
                (HERE / self.path[1:]).read_bytes(),
                kind="text/css" if self.path.endswith("css") else "text/javascript",
            )
        if not self.host() or self.path != "/":
            return self.answer({}, 403)
        try:
            key = self.server.session()
        except Refused:
            return self.answer({}, 503)
        self.answer(
            (HERE / "bridge.html").read_text(encoding="utf8").replace("@MODE@", self.server.engine),
            kind="text/html",
            cookie="rv_game=" + key,
        )

    def post(self):
        obj = self.body()
        op = self.path.removeprefix("/mission/scientific-")
        if self.path != "/mission/scientific-" + op or op not in REQUEST:
            raise Refused(400)
        request = REQUEST[op].model_validate(obj)
        cookies = SimpleCookie(self.headers.get("Cookie", ""))
        if "rv_game" not in cookies:
            raise Refused(403)
        key = cookies["rv_game"].value
        session = self.server.sessions.get(key)
        if not session:
            raise Refused(403)
        with session.lock:
            owner = session.state.setdefault("owner", secrets.token_urlsafe())
        target = self.server.target
        headers = {
            "Origin": target,
            "x-rv": "local",
            "X-Game-Session": owner,
            "Authorization": "Bearer " + self.server.secret,
        }
        try:
            with httpx.Client(trust_env=False, timeout=180) as client:
                r = client.post(
                    target + "/api/v1/demo/" + op,
                    headers=headers,
                    json=request.model_dump(),
                )
            if r.status_code != 200:
                raise Refused(r.status_code if r.status_code in (400, 403) else 503)
            return Reply.model_validate_json(r.content).model_dump()
        except (httpx.HTTPError, ValueError):
            raise Refused(503)


@contextlib.contextmanager
def host(engine="mock", factory=None):
    secret = secrets.token_urlsafe()
    with (
        Server(
            0,
            Handler,
            engine,
            secret=secret,
            factory=factory or (simulated if engine == "mock" else model_for),
        ) as service,
        Server(0, Bridge, engine=engine, secret=secret) as bridge,
    ):
        if 8767 in (service.server_port, bridge.server_port):
            raise RuntimeError
        service.root = service.jobs.root = run_dir()
        bridge.target = service.origin
        threads = [threading.Thread(target=s.serve_forever) for s in (service, bridge)]
        for t in threads:
            t.start()
        try:
            yield service, bridge
        finally:
            bridge.shutdown()
            service.shutdown()
            for t in threads:
                t.join()


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--backend", choices=["mock", "rules", "8080", "18088"], default="mock")
    p.add_argument("--serve", action="store_true")
    args = p.parse_args()
    with host(args.backend) as (s, b):
        print("service", s.origin, "bridge", b.origin, s.root, flush=True)
        if args.serve:
            try:
                threading.Event().wait()
            except KeyboardInterrupt:
                return
        else:
            subprocess.run(
                [
                    "node",
                    str(HERE / "verify.cjs"),
                    s.origin,
                    b.origin,
                    str(s.root),
                    args.backend,
                ],
                check=True,
            )


if __name__ == "__main__":
    main()
