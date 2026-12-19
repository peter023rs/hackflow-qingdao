"""FastAPI 应用：静态托管前端 + REST API。全部监听 127.0.0.1（本机回环）。"""
import os
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from .database import init_db, get_conn, audit
from .services import ingest, search, simulation, model_manager, approval

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

app = FastAPI(title="AI 智能科研平台 · 本地服务", version="1.0")
init_db()


# ---------- 基础 ----------
@app.get("/api/health")
def health():
    return {"ok": True, "service": "local", "public_network": False}


@app.get("/api/audit")
def get_audit():
    conn = get_conn()
    rows = conn.execute("SELECT time,action,target,result FROM audit ORDER BY id DESC LIMIT 50").fetchall()
    conn.close()
    return [dict(r) for r in rows]


# ---------- 上传入库 ----------
@app.post("/api/upload")
async def upload(files: list[UploadFile] = File(...),
                 level: str = Form("公开"),
                 project: str = Form("未分组"),
                 adapt: bool = Form(False)):
    payload = [(f.filename, await f.read()) for f in files]
    saved = ingest.save_upload(payload, level=level, project=project, adapt=adapt)
    return {"ok": True, "count": len(saved), "files": saved}


# ---------- 检索 ----------
@app.get("/api/search")
def do_search(q: str = ""):
    if not q.strip():
        raise HTTPException(400, "关键词不能为空")
    audit("检索", f"简单搜索 · {q}", "完成（本地）")
    return search.search(q.strip())


# ---------- 仿真 ----------
class SimParams(BaseModel):
    samples: int = 10000
    seed: int = 20261219
    bins: int = 12


@app.post("/api/simulate")
def do_simulate(p: SimParams):
    audit("仿真", f"蒙特卡洛 · 样本 {p.samples} · 种子 {p.seed}", "完成（本机）")
    return simulation.run(p.samples, p.seed, p.bins)


# ---------- 模型 ----------
class ModelCfg(BaseModel):
    name: str
    mode: str = "file"          # file | api
    endpoint: str = ""          # 权重路径 或 服务地址
    runtime: str = "llama.cpp"
    fmt: str = ""
    ctx: str = "16K"
    temperature: float = 0.7


@app.post("/api/models")
def register_model(cfg: ModelCfg):
    try:
        return {"ok": True, **model_manager.register(**cfg.model_dump())}
    except ValueError as e:
        raise HTTPException(400, str(e))


@app.post("/api/models/{model_id}/load")
def load_model(model_id: int):
    try:
        return {"ok": True, **model_manager.load(model_id)}
    except ValueError as e:
        raise HTTPException(404, str(e))


@app.get("/api/models")
def get_models():
    return model_manager.list_models()


class ChatQ(BaseModel):
    model_id: int
    question: str


@app.post("/api/chat")
def chat(q: ChatQ):
    answer = model_manager.chat(q.model_id, q.question)
    if answer is None:
        return {"ok": False, "reason": "该模型未接入内网推理服务，走前端本地演示"}
    return {"ok": True, "answer": answer}


# ---------- 外发审批 ----------
class ApprovalReq(BaseModel):
    filename: str
    level: str
    reason: str = ""


@app.post("/api/approval")
def do_approval(req: ApprovalReq):
    res = approval.approve(req.filename, req.level, req.reason)
    if res["approved"]:
        res["preview"] = approval.desensitize("（示例段落）实验数据与结论……")
    return res


# ---------- 静态前端（放在最后，避免吞掉 /api 路由） ----------
app.mount("/", StaticFiles(directory=ROOT, html=True), name="frontend")
