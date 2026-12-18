import asyncio
import time

import httpx
import pytest
from pydantic import ValidationError

from researchvault.app import ORIGIN, app, grants
from researchvault.masking import Review, seal, unseal
from researchvault.spark import Match, rules


@pytest.fixture
def review():
    return Review(
        note="Maya Chen at Cedar Clinic. No fever.\nMaya Chen took 5 mg.",
        matches=[Match(kind="PERSON", text="Maya Chen"), Match(kind="SITE", text="Cedar Clinic")],
    )


def test_review_roundtrip(review):
    text, mapping = review.prepare()
    assert "Maya" not in text and "Cedar" not in text
    assert text.count(next(iter(mapping))) == 2
    sealed = seal(review, "synthetic-passphrase")
    assert b"Maya" not in bytes.fromhex(sealed)
    loaded = unseal(sealed, "synthetic-passphrase")
    assert loaded.restore(text.replace("took", "received")) == review.note.replace(
        "took", "received"
    )
    with pytest.raises(ValueError):
        unseal(sealed, "wrong-test-passphrase")
    with pytest.raises(ValueError):
        unseal(sealed[:-10] + "0000000000", "synthetic-passphrase")


def test_reject_edits(review):
    text, mapping = review.prepare()
    a, b = mapping.keys()
    other = Review(note=review.note, matches=review.matches).prepare()[0]
    for altered in (
        text.replace(a, ""),
        text.replace(b, a),
        text.replace(a, a + a),
        text.replace("No ", ""),
        text.replace("5 mg", "5 mL"),
        text.replace("5 mg", "50 mg"),
        text.replace(" at ", "\n at "),
        text + " [RV_UNKNOWN]",
        other,
        text.replace(a, "x").replace(b, a).replace("x", b),
    ):
        with pytest.raises(ValueError):
            review.restore(altered)


def test_overlap_and_reserved(review):
    with pytest.raises(ValueError):
        Review(
            note=review.note, matches=[*review.matches, Match(kind="PERSON", text="Chen")]
        ).prepare()
    for note in (review.note + " [RV_INVALID]", "unmatched"):
        with pytest.raises(ValidationError):
            Review(note=note, matches=review.matches)


def test_chinese_and_number():
    note = "编号 CN-4421，2026年5月3日，54岁。否认胸痛。"
    review = Review(note=note, matches=rules(note))
    text, mapping = review.prepare()
    assert set(mapping.values()) == {"CN-4421", "2026年5月3日", "54岁"}
    assert review.restore(text) == note
    with pytest.raises(ValueError):
        review.restore(text.replace("否认", ""))


def test_access_controls(review):
    async def exercise():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url=ORIGIN) as c:
            private = {"origin": ORIGIN, "x-rv": "local"}
            body = {"review": review.model_dump(), "masked": review.prepare()[0], "approved": True}

            async def approve(**changes):
                return await c.post("/local/approve", json={**body, **changes}, headers=private)

            assert (await c.post("/local/approve", json=body)).status_code == 400
            assert (await approve(approved=False)).status_code == 400
            assert (await approve(masked="different")).status_code == 400
            for reason in ["revoke", "expire", "complete"]:
                auth = (await approve()).json()
                key = auth["grant"]
                headers = {"Authorization": "Bearer " + key}

                async def exchange(action, headers=headers, **args):
                    return await c.post("/exchange/" + action, headers=headers, json=args)

                if reason == "revoke":
                    assert (
                        await c.post("/local/revoke", json=auth, headers=private)
                    ).status_code == 200
                elif reason == "expire":
                    grants[key].expires = time.monotonic() - 1
                else:
                    assert (await exchange("restore")).status_code == 400
                    assert (await exchange("submit", edit="early")).status_code == 400
                    approved = await exchange("read")
                    assert approved.json() == {"masked": body["masked"]}
                    assert "Maya" not in approved.text
                    assert (await exchange("read")).status_code == 400
                    assert (await exchange("submit", edit="proposal")).json() == {
                        "receipt": "Received for local review"
                    }
                    assert (await exchange("submit", edit="repeat")).status_code == 400
                    assert (
                        await c.post(
                            "/local/collect", headers=private, json={**auth, "owner": "other"}
                        )
                    ).status_code == 400
                    assert (await c.post("/local/collect", headers=private, json=auth)).json() == {
                        "edit": "proposal"
                    }
                assert (await exchange("read")).status_code == 400
                assert key not in grants

    asyncio.run(exercise())


def test_numeric_ids_do_not_overlap():
    note = "Record MRN900721 and sample 009221. Follow-up after 14 days."
    reviewed = Review(note=note, matches=rules(note))
    text, mapping = reviewed.prepare()
    assert set(mapping.values()) == {"MRN900721", "009221"}
    assert "14 days" in text
    assert reviewed.restore(text) == note
