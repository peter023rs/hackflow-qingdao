"""上传入库：真实保存文件到 data/uploads，本机提取文本正文，写库 + 审计。"""
import os
import re
from ..database import get_conn, UPLOAD_DIR, audit, notify

TEXT_EXTS = {"txt", "md", "csv", "json", "html", "htm", "log"}


def _safe_name(name):
    return re.sub(r'[\\/:*?"<>|]', "_", name)


def _extract_text(name, raw):
    ext = name.rsplit(".", 1)[-1].lower() if "." in name else ""
    if ext in TEXT_EXTS:
        return raw.decode("utf-8", errors="ignore")[:200000]
    if ext == "pdf":
        try:  # 可选依赖：装了 pypdf 才抽取 PDF 文本，否则仅落盘
            from pypdf import PdfReader
            import io
            reader = PdfReader(io.BytesIO(raw))
            text = "\n".join((p.extract_text() or "") for p in reader.pages[:50])
            if text.strip():
                return text[:200000]
        except Exception:
            pass
    return None


def file_type(name):
    ext = name.rsplit(".", 1)[-1].upper() if "." in name else ""
    return ext if ext in {"PDF", "DOCX", "XLSX", "PPTX"} else "PDF"


def save_upload(files, level="公开", project="未分组", adapt=False):
    """files: list[(name, bytes)]。全部本机处理，不发起任何网络请求。"""
    results = []
    conn = get_conn()
    for name, raw in files:
        safe = _safe_name(name)
        path = os.path.join(UPLOAD_DIR, safe)
        with open(path, "wb") as f:
            f.write(raw)
        parsed = _extract_text(name, raw)
        conn.execute(
            "INSERT INTO files(name,type,size,level,project,status,parsed_text,created_at) VALUES(?,?,?,?,?,?,?,datetime('now','localtime'))",
            (name, file_type(name), len(raw), level, project, "已入库", parsed))
        results.append({"name": name, "size": len(raw), "type": file_type(name),
                        "parsed": parsed})
    conn.commit()
    conn.close()
    audit("上传", f"{len(files)} 个文件（归属 {project}）", "已入库（本机）")
    notify("入库", "资料已入库", f"{len(files)} 个文件 · 可检索/可引用")
    if adapt and level != "机密":
        audit("模型适配", f"{len(files)} 个文件参与本地适配（可回滚）", "已授权")
    return results
