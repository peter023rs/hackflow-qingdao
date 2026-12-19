"""AStudio stays configured between edits. Each approved note has a separate lifetime."""

import asyncio
import json
import os
import time

import httpx
import pytest

from researchvault import app, astudio, bridge
from researchvault.masking import Review
from researchvault.spark import Match


def test_astudio_handoff_is_scoped_and_removed(tmp_path, monkeypatch):
    ticket = tmp_path / "private" / "astudio-grant.json"
    monkeypatch.setattr(astudio, "TICKET", ticket)
    monkeypatch.setattr(app, "grants", {})
    review = Review(
        note="Maya Chen visited the clinic.",
        matches=[Match(kind="PERSON", text="Maya Chen")],
    )
    masked = review.prepare()[0]
    body = {"review": review.model_dump(), "masked": masked, "approved": True}

    async def run():
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app.app),
            base_url=app.ORIGIN,
            headers={"origin": app.ORIGIN, "x-rv": "local"},
        ) as client:

            async def approve(**fields):
                return await client.post("/local/approve-astudio", json={**body, **fields})

            assert (await approve(approved=False)).status_code == 400
            assert (await approve(masked=review.note)).status_code == 400
            manual = (await client.post("/local/approve", json=body)).json()
            assert not ticket.exists()
            await client.post("/local/revoke", json=manual)
            for reason in ("revoke", "expire", "complete"):
                auth = (await approve()).json()
                key, port = astudio.read()
                assert key == auth["grant"] and port == 8765
                assert set(json.loads(ticket.read_text())) == {"key", "port", "until", "pid"}
                if os.name == "posix":
                    assert ticket.stat().st_mode & 0o077 == 0
                assert (await approve()).status_code == 409
                assert astudio.read()[0] == key
                if reason == "revoke":
                    await client.post("/local/revoke", json=auth)
                elif reason == "expire":
                    app.grants[key].expires = time.monotonic() - 1
                    app.expire()
                else:
                    assert app.exchange(key, "read", {}) == {"masked": masked}
                    with pytest.raises(ValueError):
                        app.exchange(key, "read", {})
                    with pytest.raises(ValueError):
                        app.exchange(key, "submit", {"edit": "Removed the placeholder."})
                    assert ticket.exists()
                    edit = masked.replace("visited", "attended")
                    app.exchange(key, "submit", {"edit": edit})
                    assert not ticket.exists()
                    result = (await client.post("/local/collect", json=auth)).json()
                    assert review.restore(result["edit"]) == "Maya Chen attended the clinic."
                assert key not in app.grants and not ticket.exists()
                with pytest.raises(ValueError):
                    astudio.read()

    asyncio.run(run())


def test_astudio_never_falls_back_to_a_manual_grant(tmp_path, monkeypatch):
    monkeypatch.setattr(astudio, "TICKET", tmp_path / "ticket")
    monkeypatch.setenv("RV_ASTUDIO", "1")
    monkeypatch.setenv("RV_GRANT", "unrelated")
    with pytest.raises(ValueError, match="Approve"):
        bridge.get_masked_copy()
    monkeypatch.setattr(astudio, "LIFETIME", -1)
    astudio.publish("expired", 8765)
    with pytest.raises(ValueError, match="Approve"):
        bridge.get_masked_copy()
    astudio.publish("new", 8765)
    astudio.clear("expired")
    assert astudio.TICKET.exists()
