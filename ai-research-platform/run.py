"""AI 智能科研平台 · 启动入口

用法：
    pip install -r requirements.txt
    python run.py            # 默认 http://127.0.0.1:3020
    python run.py 8000       # 自定义端口
"""
import sys
import uvicorn

if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 3020
    uvicorn.run("backend.main:app", host="127.0.0.1", port=port, log_level="info")
