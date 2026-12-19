"""Separate planning protocol, with no file, data or user text parameters."""

import asyncio
import json
import os
import re
import secrets
import time

import httpx

from .plots import TITLES
from .tables import Review, require


def unique(pairs):
    obj = dict(pairs)
    require(len(obj) == len(pairs), "JSON 键重复")
    return obj


def validate(text):
    try:
        require(isinstance(text, str) and len(text) <= 512)
        obj = json.loads(text, object_pairs_hook=unique)
        require(
            isinstance(obj, dict)
            and set(obj) == {"chart", "x", "y"}
            and obj["chart"] in TITLES
            and obj["x"] == "M"
            and obj["y"] == "P"
        )
        return obj["chart"]
    except (
        TimeoutError,
        httpx.HTTPError,
        ValueError,
        TypeError,
        KeyError,
        IndexError,
        RecursionError,
    ):
        raise Review("图表配置无效，仅允许预注册图表及 M、P 字段，请选择本地重新生成")


class Adapter:
    def __init__(self, live=False):
        self.live = live
        self.target = "mock://local/plan"
        self.model = "mock-chart-v1"
        if live:
            self.target = os.environ.get("RV_SCI_URL", "")
            self.model = os.environ.get("RV_SCI_MODEL", "")
            require(
                re.fullmatch(r"https://[a-zA-Z0-9.-]+(?::\d+)?/[a-zA-Z0-9_./-]+", self.target)
                and re.fullmatch(r"[\w./-]{1,100}", self.model)
                and os.environ.get("RV_SCI_KEY"),
                "缺少科研专用 HTTPS 地址、模型或密钥",
            )

    def envelope(self):
        data = {
            "task": "paired_error",
            "roles": {"M": "measurement", "P": "prediction"},
            "charts": list(TITLES),
        }
        messages = [
            {
                "role": "system",
                "content": 'Choose one listed chart. Return only JSON {"chart":"<chart>","x":"M","y":"P"}.',
            },
            {"role": "user", "content": json.dumps(data)},
        ]
        return {
            "provider": "OpenAI-compatible" if self.live else "本地模拟",
            "target": self.target,
            "method": "POST",
            "body": {
                "model": self.model,
                "messages": messages,
                "temperature": 0,
                "response_format": {"type": "json_object"},
            },
        }

    async def send(self, request):
        if not self.live:
            spec = json.loads(request["body"]["messages"][1]["content"])
            if spec.get("version") == "2":
                from .advice import simulate

                return simulate(spec)
            return '{"chart":"residual","x":"M","y":"P"}'
        async with (
            asyncio.timeout(15),
            httpx.AsyncClient(timeout=12, trust_env=False, follow_redirects=False) as client,
            client.stream(
                "POST",
                request["target"],
                json=request["body"],
                headers={
                    "Authorization": "Bearer " + os.environ["RV_SCI_KEY"],
                    "Accept-Encoding": "identity",
                },
            ) as r,
        ):
            require(
                r.status_code == 200
                and r.headers.get("content-encoding", "identity") == "identity",
                "云端拒绝请求",
            )
            raw = bytearray()
            async for chunk in r.aiter_bytes():
                raw.extend(chunk)
                require(len(raw) <= 16384, "云端响应过长")
            out = json.loads(raw, object_pairs_hook=unique)
            choice = out["choices"][0]
            require(
                choice["finish_reason"] == "stop" and not choice["message"].get("tool_calls"),
                "云端结果不完整或请求调用工具",
            )
            return choice["message"]["content"]


def prepare(state, adapter, mode):
    state.pop("grant", None)
    require(mode == "plan", "E2 禁止数据外发，无可逐项授权的数据列。纯本地模式不发送。")
    require(state.get("result", {}).get("review") is False, "请先通过本机验证")
    request = adapter.envelope()
    ticket = secrets.token_urlsafe()
    state["grant"] = (
        ticket,
        time.monotonic() + 60,
        state["revision"],
        json.dumps(request),
    )
    return {"request": request, "ticket": ticket}


async def approve(state, adapter, ticket, approved):
    grant = state.pop("grant", None)
    request = adapter.envelope()
    require(
        grant
        and len(grant) == 4
        and approved is True
        and ticket == grant[0]
        and time.monotonic() < grant[1]
        and state["revision"] == grant[2]
        and json.dumps(request) == grant[3],
        "审批失效，请重新预览",
    )
    state["sent"] = "已尝试外发，送达未知" if adapter.live else "已模拟，未外发"
    try:
        content = await adapter.send(request)
        if adapter.live:
            state["sent"] = "已外发规划请求"
        return {"chart": validate(content)}
    except Review:
        raise
    except (
        TimeoutError,
        httpx.HTTPError,
        ValueError,
        TypeError,
        KeyError,
        IndexError,
        RecursionError,
    ):
        raise Review("请求失败或超时，未重发，可选择本地生成")
