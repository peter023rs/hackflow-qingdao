"""Restricted stdio adapter. The only capability is a single approved, expiring exchange."""

import http.client
import json
import os

from mcp.server.fastmcp import FastMCP

mcp = FastMCP("ResearchVault review", log_level="ERROR")


def exchange(action, body):
    conn = http.client.HTTPConnection("127.0.0.1", 8765, timeout=8)
    try:
        conn.request(
            "POST",
            "/exchange/" + action,
            json.dumps(body),
            {
                "Content-Type": "application/json",
                "Authorization": "Bearer " + os.environ["RV_GRANT"],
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
