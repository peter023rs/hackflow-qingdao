"""简单检索：按关键词查文件名与已解析正文（纯本机 SQLite LIKE）。"""
from ..database import get_conn


def search(q):
    like = f"%{q}%"
    conn = get_conn()
    rows = conn.execute(
        "SELECT name,type,size,level,project,parsed_text FROM files "
        "WHERE name LIKE ? OR parsed_text LIKE ? ORDER BY id DESC LIMIT 50",
        (like, like)).fetchall()
    conn.close()
    hits = [{"name": r["name"], "type": r["type"], "size": r["size"],
             "level": r["level"], "project": r["project"],
             "excerpt": (r["parsed_text"] or "")[:160]} for r in rows]
    return {"query": q, "count": len(hits), "files": hits}
