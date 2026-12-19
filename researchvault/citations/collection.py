"""The public collection is an explicit list, never a scan of a user's documents."""

import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PAPERS = ROOT / "papers"
CATALOG = json.loads((PAPERS / "catalog.json").read_text(encoding="utf-8"))
NAME = "ResearchVault · Public research"
CHALLENGE = {
    "file": "paper5-transformer-attention.pdf",
    "claim": (
        "The Transformer achieves 41.8 BLEU on the WMT 2014 English-to-German "
        "translation task (Vaswani et al., 2017)."
    ),
}


def public_pdf(name):
    if name not in CATALOG:
        raise ValueError("Select a PDF in the public catalog.")
    data = (PAPERS / name).read_bytes()
    if hashlib.sha256(data).hexdigest() != CATALOG[name]["sha256"]:
        raise ValueError(f"{name} differs from the published collection. Restore it before use.")
    return data


def prepare():
    """Install the public index once. Never replace an existing saved library."""
    from . import library as store
    from .server import prepare as index

    files = {name: public_pdf(name) for name in CATALOG}
    key = next((item["id"] for item in store.list_saved() if item["name"] == NAME), None)
    if key:
        lib = store.load(key)
        if {p.file for p in lib.papers} != files.keys() or any(
            store.pdf(key, name) != data for name, data in files.items()
        ):
            raise ValueError(f"Another collection already uses {NAME}. Rename it before setup.")
    else:
        lib = index(files.items())
        if {p.file for p in lib.papers} != files.keys():
            raise ValueError(f"Not all papers could be indexed. {lib.warnings}")
        key = store.save(NAME, lib, files)
    print(f"{NAME} | {len(lib.papers)} PDFs | {lib.retrieval}")
    for warning in lib.warnings:
        print(warning)
    return key


def write_import():
    """Write the AStudio import for this machine and checkout."""
    target = ROOT / "output" / "astudio" / "researchvault-public.json"
    target.parent.mkdir(parents=True, exist_ok=True)
    server = {
        "command": sys.executable,
        "args": ["-P", "-m", "researchvault.citations.public"],
        "env": {"PYTHONPATH": str(ROOT)},
    }
    target.write_text(
        json.dumps({"mcpServers": {"researchvault-public": server}}, ensure_ascii=False, indent=2)
        + "\n",
        encoding="utf-8",
    )
    return target


if __name__ == "__main__":
    prepare()
    print(write_import())
