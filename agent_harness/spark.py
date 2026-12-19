"""仅连接本机。使用无敏感信息的探针检测能力。"""

import asyncio
import json
from typing import Literal
from urllib.parse import urlsplit

import httpx

from .contracts import Call, Config, Plan, Record


class Probe(Record):
    marker: Literal["RV42"]


class Spark:
    compact_science = True

    def __init__(self, config: Config):
        url = urlsplit(config.base_url)
        if (
            url.scheme != "http"
            or url.hostname not in {"127.0.0.1", "::1"}
            or url.netloc not in {f"127.0.0.1:{url.port}", f"[::1]:{url.port}"}
            or url.path.rstrip("/") != "/v1"
            or url.query
            or url.fragment
        ):
            raise ValueError("仅允许本机回环地址和显式端口")
        self.url = config.base_url.rstrip("/")
        self.name = config.model_name
        self.timeout = config.model_timeout
        self.capabilities = None
        self.lock = asyncio.Lock()

    async def health_check(self):
        try:
            async with httpx.AsyncClient(trust_env=False, timeout=4) as client:
                response = await client.get(self.url + "/models")
                return response.is_success and any(
                    m["id"] == self.name for m in response.json()["data"]
                )
        except (httpx.HTTPError, ValueError, TypeError, KeyError, IndexError):
            return False

    async def request(self, messages, **options):
        async with httpx.AsyncClient(trust_env=False, timeout=self.timeout) as client:
            response = await client.post(
                self.url + "/chat/completions",
                json=dict(
                    model=self.name,
                    messages=messages,
                    temperature=0,
                    max_tokens=768,
                    **options,
                ),
            )
            response.raise_for_status()
            return response.json()["choices"][0]["message"]

    async def chat(self, messages):
        return (await self.request(messages))["content"]

    async def constrained(self, messages, schema):
        definition = schema.model_json_schema()
        if schema is Plan:
            definition["required"] = ["workflow", "anomalies"]
            definition["properties"]["anomalies"].pop("default", None)
        if schema is Call:
            # 当前阶段候选工具共享参数形状，避免开放字典使约束解码失效。
            choices = json.loads(messages[-1]["content"])["args"]
            definition["properties"]["tool_name"] = {
                "type": "string",
                "enum": list(choices),
            }
            params = next(iter(choices.values()))
            definition["properties"]["arguments"] = {
                "type": "object",
                "properties": {k: {"type": "string", "enum": [v]} for k, v in params.items()},
                "required": list(params),
                "additionalProperties": False,
            }
        fmt = {
            "type": "json_schema",
            "json_schema": {
                "name": schema.__name__,
                "strict": True,
                "schema": definition,
            },
        }
        return (await self.request(messages, response_format=fmt))["content"]

    async def native(self, messages, tools):
        msg = await self.request(messages, tools=tools, tool_choice="required")
        (call,) = msg["tool_calls"]
        fn = call["function"]
        return Call(
            action="tool_call",
            tool_name=fn["name"],
            arguments=json.loads(fn["arguments"]),
            purpose="按工作流调用工具",
        ).model_dump_json()

    async def probe(self):
        async with self.lock:
            if self.capabilities is not None:
                return self.capabilities
            if not await self.health_check():
                raise RuntimeError("本机服务不可用或模型名称不匹配")
            caps = {"native": False, "structured": False}
            tools = [
                {
                    "type": "function",
                    "function": {
                        "name": "echo_probe",
                        "description": "回显标记",
                        "parameters": Probe.model_json_schema(),
                    },
                }
            ]
            try:
                for _ in range(2):
                    raw = await self.native(
                        [
                            {
                                "role": "user",
                                "content": "调用 echo_probe，marker 为 RV42",
                            }
                        ],
                        tools,
                    )
                    call = Call.model_validate_json(raw)
                    if call.tool_name != "echo_probe" or call.arguments != {"marker": "RV42"}:
                        raise ValueError
                caps["native"] = True
            except (httpx.HTTPError, ValueError, TypeError, KeyError, IndexError):
                caps["native"] = False
            try:
                for _ in range(2):
                    Probe.model_validate_json(
                        await self.constrained(
                            [{"role": "user", "content": "返回 JSON，marker 为 RV42"}],
                            Probe,
                        )
                    )
                caps["structured"] = True
            except (httpx.HTTPError, ValueError, TypeError, KeyError, IndexError):
                caps["structured"] = False
            self.capabilities = caps
            return caps

    async def structured_output(self, messages, schema):
        if not (await self.probe())["structured"]:
            raise RuntimeError("结构化输出探测失败")
        return await self.constrained(messages, schema)

    async def chat_with_tools(self, messages, tools):
        caps = await self.probe()
        if caps["native"]:
            try:
                raw = await self.native(messages, tools)
                call = Call.model_validate_json(raw)
                choices = json.loads(messages[-1]["content"])["args"]
                if choices.get(call.tool_name) == call.arguments:
                    return raw
            except (ValueError, KeyError, TypeError, httpx.HTTPStatusError):
                pass
            caps["native"] = False
        return await self.structured_output(messages, Call)


if __name__ == "__main__":
    import sys

    sys.stdout.reconfigure(encoding="utf-8")

    async def main():
        model = Spark(Config())
        if await model.health_check():
            print(await model.probe())
        else:
            print("未找到本机指定模型，无法验证原生工具调用和结构化输出")

    asyncio.run(main())
