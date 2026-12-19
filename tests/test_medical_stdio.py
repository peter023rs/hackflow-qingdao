"""End-to-end against the running local demo and a real stdio client."""

import asyncio
import os
import sys

import httpx
import pytest
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

from researchvault.app import ORIGIN
from researchvault.evaluate import CASES


@pytest.mark.skipif(
    os.environ.get("RUN_SPARK") != "1", reason="Requires local Spark and ResearchVault servers"
)
def test_stdio():
    async def exercise():
        async with httpx.AsyncClient(
            base_url=ORIGIN,
            headers={"origin": ORIGIN, "x-rv": "local"},
            trust_env=False,
            timeout=60,
        ) as client:

            async def post(action, **data):
                r = await client.post("/local/" + action, json=data)
                r.raise_for_status()
                return r.json()

            note, _, _, identifiers = CASES[0]
            review = {"note": note, **await post("scan", note=note)}
            result = await post("prepare", **review)
            review["revision"] = result["revision"]
            masked = result["masked"]
            assert not any(secret in masked for secret in identifiers)
            auth = await post("approve", review=review, masked=masked, approved=True)
            server = StdioServerParameters(
                command=sys.executable,
                args=["-m", "researchvault.bridge"],
                env={"RV_GRANT": auth["grant"]},
            )
            async with (
                stdio_client(server) as (reader, writer),
                ClientSession(reader, writer) as session,
            ):
                await session.initialize()
                assert {t.name for t in (await session.list_tools()).tools} == {
                    "get_masked_copy",
                    "submit_edit",
                }
                assert (await session.call_tool("restore_draft", {})).isError
                copy = await session.call_tool("get_masked_copy", {})
                assert copy.content[0].text == masked
                assert (await session.call_tool("get_masked_copy", {})).isError
                submitted = await session.call_tool(
                    "submit_edit", {"edit": masked.replace("visited", "attended")}
                )
                assert submitted.content[0].text == "Received for local review"
            edit = await post("collect", **auth)
            output = await post("restore", review=review, masked=masked, **edit)
            assert output["text"] == note.replace("visited", "attended")

    asyncio.run(exercise())
