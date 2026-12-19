"""Restricted stdio adapter. The only capability is a single approved, expiring exchange."""

import http.client
import json
import os

from mcp.server.fastmcp import FastMCP

from . import astudio

mcp = FastMCP("ResearchVault review", log_level="ERROR")


def exchange(action, body):
    if os.environ.get("RV_ASTUDIO") == "1":
        key, port = astudio.read()
    else:
        key, port = os.environ["RV_GRANT"], 8765
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=8)
    try:
        conn.request(
            "POST",
            "/exchange/" + action,
            json.dumps(body),
            {
                "Content-Type": "application/json",
                "Authorization": "Bearer " + key,
            },
        )
        result = conn.getresponse()
        if result.status != 200:
            raise ValueError("Request denied")
        return json.loads(result.read())
    finally:
        conn.close()


@mcp.tool()
def get_masked_copy() -> str:
    """Read this approved fictional excerpt once. Preserve all tokens and paragraph positions."""
    return exchange("read", {})["masked"]


@mcp.tool()
def submit_edit(edit: str) -> str:
    """Submit an edited copy once. Only the local author can restore it."""
    return exchange("submit", {"edit": edit})["receipt"]


if __name__ == "__main__":
    mcp.run(transport="stdio")
