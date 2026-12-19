import argparse

import uvicorn

from ..launcher import CITATION_PORT, HOST, JUDGE_PORT
from .server import app

parser = argparse.ArgumentParser()
parser.add_argument("--judge", action="store_true")
args = parser.parse_args()
app.state.judge = args.judge
port = JUDGE_PORT if args.judge else CITATION_PORT
app.state.origin = f"http://{HOST}:{port}"
uvicorn.run(app, host=HOST, port=port, access_log=False)
