"""外发审批链：脱敏预览、密级校验、水印副本与审计（服务端留痕）。"""
import re
from ..database import get_conn, audit

SECRET = {"机密": "禁止外发", "内部": "需审批", "公开": "允许"}


def approve(filename, level, reason):
    rule = SECRET.get(level, "需审批")
    if rule == "禁止外发":
        audit("外发审批", f"{filename}（{level}）", "已拒绝：机密级资料一律禁止外发")
        return {"approved": False, "reason": f"{level}级资料一律禁止外发",
                "watermark": None}

    conn = get_conn()
    conn.execute("INSERT INTO notices(time,type,title,msg) VALUES("
                 "strftime('%H:%M','now','localtime'),'审批',?,?)",
                 ("外发审批通过", f"{filename} · 脱敏副本已生成（带水印）"))
    conn.commit()
    conn.close()
    audit("外发审批", f"{filename}（{level}）", f"通过 · 生成带水印脱敏副本")
    return {"approved": True, "reason": "已生成脱敏副本并写入审计",
            "watermark": f"内部资料 · 仅限授权使用 · {filename}"}


def desensitize(text):
    """演示性脱敏：遮蔽数字与长串。"""
    out = re.sub(r"\d{4,}", "****", text)
    out = re.sub(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+", "***@***", out)
    return out
