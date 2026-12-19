# AI 智能科研平台 · 本地大模型 · 私有知识闭环

面向科研全流程的**本地私有化**科研助手：上传资料 → 知识库检索 → 文献分析 → 数据仿真 → 论文写作，安全策略贯穿全程（本地运行、数据不出域、机密级资料一律禁止外发）。

## 工程结构

```
ai-research-platform/
├── run.py                       # 启动入口（uvicorn 托管后端 + 前端静态资源）
├── requirements.txt              # Python 依赖（fastapi / uvicorn / python-multipart）
├── index.html                    # 前端入口（六个业务页 + 模型配置页）
├── assets/                       # 前端静态资源
│   ├── css/style.css             # 全站样式（亮色 SaaS 风格）
│   ├── js/api.js                 # 后端接入层（在线走真实 API，离线自动回退）
│   ├── js/core.js                # 全局机制：安全徽标 / 外发审批链 / 审计 / 通知 / 文档阅读器
│   ├── js/pages.js               # 首页 / 我的项目（真实上传链路）/ 知识库
│   ├── js/features.js            # 文献检索 / 数据仿真 / 论文写作 / 模型配置
│   ├── bg/home-bg.png            # 首页背景
│   └── icons/                    # 文件类型图标（网页二原图，未修改）
├── backend/                      # FastAPI 后端
│   ├── main.py                   # 路由与静态托管（仅监听 127.0.0.1）
│   ├── database.py               # SQLite：files / models / audit / notices 四张表
│   └── services/
│       ├── ingest.py             # 上传入库：文件落盘 data/uploads + 正文提取（PDF 可选 pypdf）
│       ├── search.py             # 简单检索：文件名 + 已解析正文 LIKE 匹配
│       ├── simulation.py         # 蒙特卡洛仿真：真实抽样，均值/标准差/偏度/峰度计算
│       ├── model_manager.py      # 自定义模型注册 / 加载 / 内网推理代理（不出公网）
│       └── approval.py           # 外发审批：脱敏预览 / 密级校验 / 水印与审计留痕
└── data/                         # 运行时生成：research.db（SQLite）+ uploads/（上传文件）
```

## 快速开始

```bash
pip install -r requirements.txt
python run.py            # http://127.0.0.1:3020
```

直接双击 `index.html` 也能离线运行全部页面（自动回退纯前端演示模式，无后端依赖）。

## REST API

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/health` | 服务心跳（本机回环，不出公网） |
| POST | `/api/upload` | 上传文件：落盘 + 正文提取 + SQLite 入库（multipart：files/level/project/adapt） |
| GET | `/api/search?q=` | 简单检索：文件名 + 已解析正文 |
| POST | `/api/simulate` | 蒙特卡洛仿真：samples/seed/bins → 均值/σ/偏度/峰度/直方图 |
| POST | `/api/models` | 注册自定义模型（name/mode/endpoint/runtime/…） |
| POST | `/api/models/{id}/load` | 标记模型就绪 |
| POST | `/api/chat` | 智能搜索代理：仅转发到你配置的**内网** OpenAI 兼容服务 |
| POST | `/api/approval` | 外发审批：机密一律拒绝；通过则生成脱敏水印副本 |
| GET | `/api/audit` | 审计日志（最近 50 条） |

## 安全设计（与交互说明书一致）

- **本地运行·未连接公网**：后端仅监听 `127.0.0.1`，不发起任何公网请求
- **上传即授权边界**：文件真实保存在本机 `data/uploads`，解析/切分/向量化全部在本机完成
- **外发审批链**：脱敏预览 → 密级校验（机密禁止）→ 水印副本 → 审计留痕（SQLite `audit` 表）
- **模型适配**：自定义模型配置（权重路径或内网服务地址）仅保存在本机 SQLite；机密级资料一律不进入适配
- **过程可复现**：仿真同参数同种子可复现；审计日志完整记录检索、上传、外发、模型事件
