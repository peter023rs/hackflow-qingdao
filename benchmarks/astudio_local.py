"""Repeat the public-paper demonstration with AStudio's bundled macOS CLI and local Spark."""

import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from researchvault import launcher
from researchvault.citations.collection import CHALLENGE, ROOT

PORT = 18089
CONTEXT = 24576
CLIENT_PATH = Path("AStudio.app/Contents/Resources/bin/acode-darwin-arm64")


def local_config():
    return f"""model_provider = "local-spark"
model = "{launcher.MODEL}"
model_context_window = {CONTEXT}
model_reasoning_effort = "low"
web_search = "disabled"
[model_providers.local-spark]
name = "Local Spark"
base_url = "http://127.0.0.1:{PORT}/v1"
wire_api = "responses"
requires_openai_auth = false
[mcp_servers.researchvault-public]
command = {json.dumps(sys.executable)}
args = ["-P", "-m", "researchvault.citations.public"]
[mcp_servers.researchvault-public.env]
PYTHONPATH = {json.dumps(str(ROOT))}
RV_PUBLIC_PAPER = {json.dumps(CHALLENGE["file"])}
[features]
shell_tool = false
apps = false
plugins = false
multi_agent = false
"""


PROMPT = f"""The user authorizes this read-only local test using only the ResearchVault public MCP server and {CHALLENGE["file"]}. Only this one public PDF is available. No shell, files, internet or other tools. If permission is refused or a tool is unavailable, stop immediately. Do not retry.
1. Call search_public_paper for "WMT 2014 English-to-German BLEU".
2. Call verify_public_claim with filename {CHALLENGE["file"]} and claim "{CHALLENGE["claim"]}"
3. Pass the exact returned quote, page and filename to confirm_public_quote. If no match, stop.
4. For a conflict, substitute only the corrected number from the evidence and call verify_public_claim once more.
Report actual tool results and cited page in Chinese. Never simulate results.
"""


def run():
    client = next(
        (
            base / CLIENT_PATH
            for base in (Path.home() / "Applications", Path("/Applications"))
            if (base / CLIENT_PATH).is_file()
        ),
        None,
    )
    if client is None or launcher.target() != "darwin-arm64":
        sys.exit(
            "This local CLI rehearsal needs AStudio on Apple silicon. Use the public Skill in Desktop."
        )
    if not launcher.ready(launcher.PORT):
        sys.exit("Start ./start.sh --judge before running the local AStudio rehearsal.")
    # The CLI tool descriptions exceed the review server's 8192-token context.
    command = [
        str(launcher.runtime(launcher.target())),
        "-m",
        str(launcher.STORE / launcher.WEIGHTS),
        "--alias",
        launcher.MODEL,
        "--host",
        launcher.HOST,
        "--port",
        str(PORT),
        "--offline",
        "--jinja",
        "--reasoning-format",
        "deepseek",
        "--ctx-size",
        str(CONTEXT),
        "--parallel",
        "1",
        "--no-webui",
        "--log-disable",
    ]
    with launcher.service(PORT, command), tempfile.TemporaryDirectory() as folder:
        work = Path(folder) / "work"
        work.mkdir()
        home = Path(folder) / "home"
        shutil.copytree(ROOT / "skills/researchvault-public", home / "skills/researchvault-public")
        (home / "config.toml").write_text(local_config(), encoding="utf-8")
        env = dict(os.environ, ACODE_HOME=str(home), CODEX_HOME=str(home))
        env.pop("OPENAI_API_KEY", None)
        with subprocess.Popen(
            [
                str(client),
                "exec",
                "--ephemeral",
                "--skip-git-repo-check",
                "--sandbox",
                "read-only",
                "-C",
                str(work),
                "--json",
                "-",
            ],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            text=True,
            cwd=folder,
            env=env,
        ) as process:
            process.stdin.write(PROMPT)
            process.stdin.close()
            for line in process.stdout:
                event = json.loads(line)
                item = event.get("item", {})
                if event["type"] == "item.started" and item["type"] == "mcp_tool_call":
                    print(item["tool"], item["arguments"], flush=True)
                if event["type"] == "item.completed" and item["type"] == "mcp_tool_call":
                    if item.get("error"):
                        print(item["error"], file=sys.stderr)
                    else:
                        print(item["result"]["content"][0]["text"], flush=True)
                if item.get("type") == "agent_message" and event["type"] == "item.completed":
                    print(item["text"], flush=True)
                if event["type"] in ("error", "turn.failed") or item.get("type") == "error":
                    print(item.get("message") or event, file=sys.stderr)
            return process.wait()


if __name__ == "__main__":
    sys.exit(run())
