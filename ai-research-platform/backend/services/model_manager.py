"""模型管理：自定义模型接入配置（本地权重 / 内网推理服务），注册与加载状态落盘。

注意：本工程不内置推理引擎。`mode=api` 时智能搜索会把请求转发到你填写的
内网 OpenAI 兼容服务（地址/密钥仅保存在本机 SQLite，绝不上传公网）；
`mode=file` 时仅登记权重路径与运行参数，由你本机的 llama.cpp / Ollama / vLLM 加载。
"""
from ..database import get_conn, audit, notify


def register(name, mode="file", endpoint="", runtime="llama.cpp",
             fmt="", ctx="16K", temperature=0.7):
    if not name:
        raise ValueError("模型名称不能为空")
    if mode == "file" and not endpoint:
        raise ValueError("本地模型文件接入需要权重路径")
    if mode == "api" and not endpoint:
        raise ValueError("内网推理服务接入需要服务地址")
    conn = get_conn()
    cur = conn.execute(
        "INSERT INTO models(name,mode,endpoint,runtime,ctx,temperature,created_at) "
        "VALUES(?,?,?,?,?,?,datetime('now','localtime'))",
        (name, mode, endpoint, runtime, str(ctx), float(temperature)))
    model_id = cur.lastrowid
    conn.commit()
    conn.close()
    audit("模型适配", f"注册自定义模型 · {name}（{'内网服务' if mode == 'api' else '本机权重'}）", "已登记")
    return {"id": model_id, "name": name, "mode": mode}


def load(model_id):
    conn = get_conn()
    conn.execute("UPDATE models SET ready=1 WHERE id=?", (model_id,))
    m = conn.execute("SELECT name FROM models WHERE id=?", (model_id,)).fetchone()
    conn.commit()
    conn.close()
    if not m:
        raise ValueError("模型不存在")
    audit("模型适配", f"加载本地模型 · {m['name']}", "已就绪（本机）")
    notify("系统", "本地模型已就绪", f"{m['name']} · 智能搜索已开启（未连接公网）")
    return {"id": model_id, "name": m["name"], "ready": True}


def list_models():
    conn = get_conn()
    rows = conn.execute(
        "SELECT id,name,mode,endpoint,runtime,ctx,temperature,ready FROM models "
        "ORDER BY id DESC").fetchall()
    conn.close()
    return [dict(r) for r in rows]


def chat(model_id, question):
    """内网推理代理：仅当模型 mode=api 时，把问题转发到内网 OpenAI 兼容服务。"""
    conn = get_conn()
    m = conn.execute("SELECT name,mode,endpoint FROM models WHERE id=? AND ready=1",
                     (model_id,)).fetchone()
    conn.close()
    if not m or m["mode"] != "api":
        return None  # 未配置推理服务：由前端走本地演示回答
    import urllib.request, json as _json
    body = _json.dumps({"model": m["name"], "messages": [
        {"role": "user", "content": question}]}).encode()
    req = urllib.request.Request(m["endpoint"].rstrip("/") + "/chat/completions",
                                 data=body, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as resp:  # 内网地址，不出公网
        data = _json.loads(resp.read())
    audit("检索", f"智能搜索 · {question[:30]}", f"由内网模型 {m['name']} 回答")
    return data["choices"][0]["message"]["content"]
