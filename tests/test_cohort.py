"""Aggregate-only analysis and single-use consent with no external calls."""

import asyncio
import time

import httpx
import pytest

from researchvault import app, cloud, cohort

ROWS = [
    {"keyword": True, "status": "family"},
    {"keyword": True, "status": "present"},
    {"keyword": False, "status": "present"},
    {"keyword": False, "status": "unmentioned"},
]


def test_classification_and_counts(monkeypatch):
    monkeypatch.setattr(cohort.spark, "interpret", lambda *_: "resolved")
    for note in ["林小雨的咳嗽已消失", "Maya stopped coughing.", "No coughs.", "She coughed."]:
        assert cohort.classify(note) == {"keyword": True, "status": "resolved"}
    assert not cohort.classify("Hiccoughs.")["keyword"]
    counts = cohort.summarize(ROWS)
    assert counts["notes"] == 4
    assert counts["keyword_hits"] == 2
    assert counts["keyword_hits_with_current_cough"] == 1
    assert counts["reviewed_status"]["present"] == 2
    assert sum(counts["reviewed_status"].values()) == 4
    assert cohort.prompt(ROWS) == cohort.prompt(ROWS[::-1])


@pytest.mark.parametrize(
    "rows",
    [
        ROWS[:1],
        ROWS * 8,
        [*ROWS, {"keyword": "true", "status": "present"}],
        [*ROWS, {"keyword": True, "status": "name: Maya"}],
        [*ROWS, {**ROWS[0], "note": "Maya"}],
    ],
)
def test_outgoing_schema_rejects_untrusted_fields(rows):
    with pytest.raises(ValueError):
        cohort.prompt(rows)


def test_single_use_aggregate_approval(monkeypatch):
    sent = []

    async def capture(prompt):
        sent.append(prompt)
        return "Interpretation"

    monkeypatch.setattr(cloud, "run_prompt", capture)

    async def exercise():
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app.app),
            base_url=app.ORIGIN,
            headers={"origin": app.ORIGIN, "x-rv": "local"},
        ) as client:

            async def preview():
                r = await client.post("/local/cohort-preview", json={"rows": ROWS})
                assert r.json()["prompt"] == cohort.prompt(ROWS)
                return r.json()["ticket"]

            async def send(ticket, **opts):
                return await client.post(
                    "/local/cohort-send",
                    json={"ticket": ticket, "rows": ROWS, "approved": True, **opts},
                )

            cancelled = await preview()
            await client.post("/local/cloud-cancel", json={"ticket": cancelled})
            assert (await send(cancelled)).status_code == 400
            assert (await send(await preview(), rows=ROWS[:-1])).status_code == 400
            assert (await send(await preview(), approved=False)).status_code == 400
            expired = await preview()
            app.previews[expired] = (cloud.prompt_digest(cohort.prompt(ROWS)), time.monotonic() - 5)
            assert (await send(expired)).status_code == 400
            other = await client.post(
                "/local/cloud-send",
                json={"ticket": await preview(), "masked": "hello", "approved": True},
            )
            assert other.status_code == 400 and not sent
            ticket = await preview()
            assert (await send(ticket)).json()["analysis"] == "Interpretation"
            assert (await send(ticket)).status_code == 400
            assert sent == [cohort.prompt(ROWS)]
            assert not app.grants and not app.cloud_busy

    asyncio.run(exercise())
