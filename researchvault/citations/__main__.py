import uvicorn

from .server import app

uvicorn.run(app, host="127.0.0.1", port=8766, access_log=False)
