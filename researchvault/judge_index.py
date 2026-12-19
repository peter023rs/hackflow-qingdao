"""Build Lan's public-only SQLite index. Network access occurs only in this command."""

import re
import sqlite3
import tempfile
from contextlib import closing
from datetime import date
from pathlib import Path
from urllib.parse import urldefrag

import httpx

from .citations import bge, vectors

ROOT = Path(__file__).resolve().parents[1]
DATABASE = ROOT / "rag_store" / "astudio-judge.sqlite3"
GUIDE = "https://agent.xfyun.cn/studio-guide/"
PAGES = (
    "intro",
    "quickstart",
    "features",
    "cases",
    "tips",
    "pricing",
    "faq",
    "agreements/auto-renewal-service",
    "agreements/product-subscription-service",
    "agreements/user-service-client",
    "agreements/user-service-web",
    "agreements/privacy-client",
    "agreements/privacy-web",
    "agreements/personal-information-collection-list-zh-CN",
    "agreements/third-party-sharing-list-zh-CN",
)
REPORTS = {
    "2026-10-20/1225611744.pdf": "科大讯飞 2026 年第三季度报告",
    "2026-08-21/1225485550.PDF": "科大讯飞 2026 年半年度报告",
    "2026-04-29/1225233581.PDF": "科大讯飞 2025 年年度报告",
}


def briefs():
    for name in ("astudio", "iflytek"):
        path = ROOT / "research-notes" / f"{name}.md"
        for section in re.split(r"^## ", path.read_text(encoding="utf8"), flags=re.MULTILINE)[1:]:
            heading, link, en, zh = [s.strip() for s in section.splitlines() if s.strip()]
            title, chinese = heading.split(" | ")
            url = re.fullmatch(r"\[.+?\]\((https://[^ ]+)\)", link)
            if not url:
                raise ValueError(f"Bad reference for {heading}")
            yield title, chinese, url[1], en, zh


def chunks(text, limit=380):
    text = " ".join(text.replace("\u200b", "").split())
    while len(text) > limit:
        end = text.rfind("。", limit // 2, limit) + 1 or limit
        yield text[:end]
        text = text[end:]
    if text.strip():
        yield text.strip()


def guide_sections(content, url):
    from lxml import html

    root = html.fromstring(content.decode("utf8"))
    heading = root.xpath("//main//article//h1")[0]
    page = heading.text_content().replace("\u200b", "").strip()
    title, link, body = page, url, []
    for element in [*heading.itersiblings(), None]:
        if element is None or element.tag in ("h2", "h3", "h4"):
            for part in chunks(" ".join(body)):
                yield page, title, link, "", part
            if element is None:
                break
            title = element.text_content().replace("\u200b", "").strip()
            link = url + "#" + element.get("id", "")
            body = []
        elif element.tag == "table":
            for row in element.xpath(".//tr"):
                body.append(" | ".join(cell.text_content() for cell in row))
        elif element.tag not in ("script", "style", "noscript"):
            body.append(" ".join(element.itertext()))


def report_sections(content, url, title):
    import pymupdf

    with pymupdf.open(stream=content, filetype="pdf") as doc:
        if "科大讯飞" not in doc[0].get_text():
            raise ValueError(f"Unexpected filing at {url}")
        for page in doc:
            lines = page.get_text().splitlines()
            if len(lines) > 2 and "科大讯飞股份有限公司" in lines[0] and lines[1].isdigit():
                lines = lines[2:]
            for part in chunks(" ".join(lines)):
                yield title, title, f"{url}#page={page.number + 1}", "", part


def public_records():
    with httpx.Client(timeout=45, follow_redirects=True) as client:
        for path in PAGES:
            url = GUIDE + path
            yield from guide_sections(client.get(url).raise_for_status().content, url)
        for path, title in REPORTS.items():
            url = "https://static.cninfo.com.cn/finalpage/" + path
            yield from report_sections(client.get(url).raise_for_status().content, url, title)


def build(records, destination=DATABASE):
    import numpy as np

    chinese = bge.encoder()
    if chinese is None:
        raise RuntimeError("Install the local Chinese model with setup --rag first.")
    records = list(dict.fromkeys(records))
    destination.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=destination.parent) as folder:
        staged = Path(folder) / "index.sqlite3"
        with closing(sqlite3.connect(staged)) as db, db:
            db.execute("""CREATE TABLE passages(
                title TEXT, title_zh TEXT, url TEXT, en TEXT, zh TEXT,
                mini BLOB, bge BLOB NOT NULL, accessed TEXT)""")
            for start in range(0, len(records), 32):
                batch = records[start : start + 32]
                zh = chinese([f"{r[1]} {r[4]}" for r in batch])
                english = [f"{r[0]} {r[3]}" for r in batch if r[3]]
                en = iter(vectors.embed(english) if english else [])
                for row, vector in zip(batch, zh, strict=True):
                    blob = np.asarray(vector, dtype="<f4")
                    if blob.shape != (512,) or not np.isfinite(blob).all():
                        raise ValueError("Invalid BGE vector")
                    db.execute(
                        "INSERT INTO passages VALUES (?,?,?,?,?,?,?,?)",
                        (
                            *row,
                            next(en) if row[3] else None,
                            blob.tobytes(),
                            date.today().isoformat(),
                        ),
                    )
        staged.replace(destination)
    print(
        f"{len(records)} passages, {len({urldefrag(r[2]).url for r in records})} source documents in {destination}"
    )


if __name__ == "__main__":
    build([*briefs(), *public_records()])
