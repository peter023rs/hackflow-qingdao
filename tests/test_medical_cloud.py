"""No network or inference required. Live transport is tested separately with fictional text."""

import asyncio
import json
import time
from pathlib import Path

import httpx
import pytest

from researchvault import app, cloud
from researchvault.masking import Review
from researchvault.spark import Match


def test_cloud_approval(monkeypatch):
    review = Review(
        note="Fictional Name visited Demo Hospital.",
        matches=[
            Match(text="Fictional Name", kind="PERSON"),
            Match(text="Demo Hospital", kind="SITE"),
        ],
    )
    text = review.prepare()[0]
    outbound = []

    async def handoff(key, digest):
        excerpt = app.exchange(key, "read", {})["masked"]
        assert cloud.fingerprint(excerpt) == digest
        outbound.append(excerpt)
        app.exchange(key, "submit", {"edit": excerpt.replace("visited", "attended")})

    monkeypatch.setattr(cloud, "handoff", handoff)

    async def exercise():
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app.app),
            base_url=app.ORIGIN,
            headers={"origin": app.ORIGIN, "x-rv": "local"},
        ) as c:

            async def preview():
                r = await c.post(
                    "/local/cloud-preview", json={"review": review.model_dump(), "masked": text}
                )
                assert r.status_code == 200
                assert r.json()["prompt"] == cloud.prompt(text)
                assert all(m.text not in r.text for m in review.matches)
                return r.json()["ticket"]

            async def send(token, **changes):
                return await c.post(
                    "/local/cloud-send",
                    json={"ticket": token, "masked": text, "approved": True, **changes},
                )

            cancelled = await preview()
            assert (
                await c.post("/local/cloud-cancel", json={"ticket": cancelled})
            ).status_code == 200
            assert (await send(cancelled)).status_code == 400
            assert (await send(await preview(), approved=False)).status_code == 400
            assert (await send(await preview(), masked=review.note)).status_code == 400
            expired = await preview()
            app.previews[expired] = (cloud.fingerprint(text), time.monotonic() - 1)
            assert (await send(expired)).status_code == 400
            wrong_model = await preview()
            with monkeypatch.context() as scoped:
                scoped.setattr(cloud, "MODEL", "other")
                assert (await send(wrong_model)).status_code == 400
            assert not outbound
            ticket = await preview()
            result = await send(ticket)
            assert result.status_code == 200
            assert review.restore(result.json()["edit"]) == "Fictional Name attended Demo Hospital."
            assert (await send(ticket)).status_code == 400
            assert outbound == [text]
            assert not app.grants

            async def failed(*args):
                raise RuntimeError("sensitive failure detail")

            monkeypatch.setattr(cloud, "handoff", failed)
            failed_response = await send(await preview())
            assert failed_response.status_code == 502
            assert "sensitive failure detail" not in failed_response.text
            assert not app.grants and not app.cloud_busy
            partial = Review(note="Fictional Name called 202-555-0112.", matches=review.matches[:1])
            res = await c.post(
                "/local/cloud-preview",
                json={"review": partial.model_dump(), "masked": partial.prepare()[0]},
            )
            assert res.status_code == 400

    asyncio.run(exercise())


def test_editor_input(monkeypatch):
    masked = "[RV_PERSON_0011223344_1] improved."
    monkeypatch.setenv("RV_GRANT", "do-not-pass")
    monkeypatch.setattr(cloud.shutil, "which", lambda _: "/bin/codex")

    class Editor:
        returncode = 0

        async def communicate(self, body):
            assert body == cloud.prompt(masked).encode()
            return (
                json.dumps(
                    {
                        "type": "item.completed",
                        "item": {"type": "agent_message", "text": masked, "phase": "final_answer"},
                    }
                )
                + "\n"
                + json.dumps({"type": "turn.completed"})
            ).encode(), None

    async def launch(*args, **kwargs):
        assert masked not in " ".join(args)
        assert not list(Path(kwargs["cwd"]).iterdir())
        assert "RV_GRANT" not in kwargs["env"]
        assert "--ephemeral" in args and "read-only" in args
        return Editor()

    monkeypatch.setattr(asyncio, "create_subprocess_exec", launch)
    assert asyncio.run(cloud.edit_text(masked)) == masked


@pytest.mark.parametrize(
    ("before", "after"),
    [
        ("visited clinic", "attended clinic"),
        ("患者就诊", "患者复诊"),
        ("[RV_ID_1234567890_2] no fever.", "[RV_ID_1234567890_2] no fever."),
    ],
)
def test_changes(before, after):
    spans = cloud.changes(before, after)
    assert "".join(s for op, s in spans if op != "ins") == before
    assert "".join(s for op, s in spans if op != "del") == after
