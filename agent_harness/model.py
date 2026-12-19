import json
import re
from typing import Protocol

from .contracts import Call, Finish, Plan


class Adapter(Protocol):
    name: str

    async def chat(self, messages): ...
    async def chat_with_tools(self, messages, tools): ...
    async def structured_output(self, messages, schema): ...
    async def health_check(self): ...


class MockModel:
    name = "MockModel"

    async def health_check(self):
        return True

    async def chat(self, messages):
        return messages[-1]["content"]

    async def structured_output(self, messages, schema):
        data = json.loads(messages[-1]["content"])
        if schema is Plan:
            q = data["query"]
            workflow = (
                "cloud"
                if re.search(r"云(?:端)?分析|上传(?:到)?云", q)
                and not re.search(r"不|禁止|别|仅本地|拒绝|无需", q)
                else "search"
                if any(x in q for x in ("检索", "证据", "文献", "均值"))
                else "local"
            )
            return Plan(workflow=workflow, anomalies="异常" in q).model_dump_json()
        if schema is Finish:
            return Finish(action="finish", **data["answer"]).model_dump_json()
        return await self.chat_with_tools(messages, data["tools"])

    async def chat_with_tools(self, messages, tools):
        data = json.loads(messages[-1]["content"])
        name = tools[0]["function"]["name"]
        if "detect_anomalies" in data["args"] and data["anomalies"]:
            name = "detect_anomalies"
        return Call(
            action="tool_call",
            tool_name=name,
            arguments=data["args"][name],
            purpose="执行当前研究步骤",
        ).model_dump_json()
