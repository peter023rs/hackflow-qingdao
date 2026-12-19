"""Local handoff for a long-running AStudio stdio client. Never store a note here."""

import json
import os
import tempfile
import time
from pathlib import Path

TICKET = Path.home() / ".researchvault" / "astudio-grant.json"
LIFETIME = 600


def publish(key: str, port: int):
    """Only the author can opt into this handoff. One pending approval per device."""
    TICKET.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    if TICKET.exists():
        old = json.loads(TICKET.read_text())
        if old["until"] > time.time() and old["pid"] != os.getpid():
            try:
                # A different local workspace may still be waiting for a reply.
                if os.name == "posix":
                    os.kill(old["pid"], 0)
                raise ValueError("AStudio approval already pending")
            except ProcessLookupError:
                pass
    with tempfile.NamedTemporaryFile(mode="w", dir=TICKET.parent, delete=False) as f:
        json.dump(
            {"key": key, "port": port, "until": time.time() + LIFETIME, "pid": os.getpid()}, f
        )
    Path(f.name).replace(TICKET)


def read():
    try:
        ticket = json.loads(TICKET.read_text())
        if ticket["until"] > time.time() and 0 < ticket["port"] <= 65535:
            return ticket["key"], ticket["port"]
    except (OSError, ValueError, TypeError, KeyError):
        pass
    raise ValueError("Approve an AStudio handoff in ResearchVault first.")


def clear(key):
    try:
        if json.loads(TICKET.read_text())["key"] == key:
            TICKET.unlink(missing_ok=True)
    except (OSError, KeyError, TypeError, ValueError):
        # In-memory revocation is authoritative even if cleanup fails.
        pass
