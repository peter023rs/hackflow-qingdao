"""Scientific collaboration v2. Only pre-approved synthetic aggregates can be shared."""

import hashlib
import json
import secrets
import time
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from .cloud import unique
from .extra import NAMES, PUBLIC_QUESTION, calculate, public_table
from .tables import Review, require


class Closed(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")


class Conclusion(Closed):
    template: Literal["first_higher", "second_higher", "equal"]
    evidence: list[Literal["G1.mean", "G2.mean"]] = Field(min_length=2, max_length=2)


class Advice(Closed):
    version: Literal["2"]
    task: Literal["paired_error", "describe", "compare"]
    steps: list[Literal["pair_metrics", "residuals", "frequency", "describe", "group_summary"]] = (
        Field(min_length=1, max_length=3)
    )
    charts: list[Literal["scatter", "histogram", "residual", "distribution", "groups"]] = Field(
        min_length=1, max_length=3
    )
    conclusions: list[Conclusion] = Field(max_length=1)
    guidance: Literal["check_reference", "inspect_residual", "read_frequency", "compare_spread"]
    limitation: Literal["no_causality", "check_sampling"]
    review: bool


PUBLIC_OPTIONS = {
    "task": "compare",
    "question": PUBLIC_QUESTION,
    "unit": "HV",
    "choices": ["group", "measurement"],
    "exclude": False,
}
TOOLS = {
    "paired_error": ["pair_metrics", "residuals", "frequency"],
    "describe": ["describe", "frequency"],
    "compare": ["group_summary", "frequency"],
}


GUIDANCE = {
    "scatter": ("check_reference", "检查散点相对 y=x 的位置"),
    "residual": ("inspect_residual", "检查残差相对零线的位置"),
    "histogram": ("read_frequency", "检查各误差区间频数"),
    "distribution": ("read_frequency", "检查数值分布与频数"),
    "groups": ("compare_spread", "对照组内离散度与组均值"),
}


def release(state, approved):
    require(
        state.get("public") in ("batch", "reverse") and state["result"]["task"] == "compare",
        "E2 及普通文件的原始和派生数据禁止发布，仅预核准的公开合成分组可模拟授权",
    )
    require(approved == ["G1.mean", "G2.mean"], "须逐项批准两组均值及计数，不能组合其他字段")
    # Reconstruct only from the independent fixture. Never query a user's data for release.
    fixture = public_table(state["public"] == "reverse")
    expected = calculate(fixture, PUBLIC_OPTIONS)
    groups = expected["groups"]
    require(
        state["result"]["groups"] == groups and state["result"]["metrics"] == expected["metrics"],
        "来源或口径变化，拒绝发布",
    )
    require(
        len(groups) == 2
        and all(g["n"] >= 10 and g["sd"] > 0 and 80 <= g["mean"] <= 150 for g in groups),
        "稀有组、极值或组合反推风险",
    )
    return [
        {
            "id": g["alias"] + ".mean",
            "n": g["n"],
            "unit": "HV",
            "value": round(g["mean"], 1),
        }
        for g in groups
    ]


def envelope(state, adapter, mode, approved):
    result = state.get("result", {})
    require(
        result.get("review") is False and mode in ("plan", "data"),
        "请先复算并选择协作方式",
    )
    task = result["task"]
    data = {
        "version": "2",
        "task": task,
        "roles": {"paired_error": ["M", "P"], "describe": ["V"], "compare": ["G", "V"]}[task],
        "tools": TOOLS[task],
        "charts": list(result["charts"]),
        "focus": result["focus"],
        "guidance": GUIDANCE[result["focus"]][0],
    }
    if mode == "data":
        require(not adapter.live, "当前聚合发布仅核准本地模拟，真实服务不允许接收数据")
        data["evidence"] = release(state, approved)
    else:
        require(not approved)
    req = adapter.envelope()
    req["body"]["messages"] = [
        {
            "role": "system",
            "content": "Select requested steps starting with the first tool. Use listed chart IDs. Put focus first. Copy guidance. No facts without evidence. For two means compare G1 and G2 in order. Output JSON only. Schema "
            + json.dumps(Advice.model_json_schema(), separators=(",", ":")),
        },
        {"role": "user", "content": json.dumps(data)},
    ]
    return req


def verdict(evidence):
    a, b = [x["value"] for x in evidence]
    return "first_higher" if a > b else "second_higher" if b > a else "equal"


def simulate(data):
    facts = []
    if data.get("evidence"):
        facts = [{"template": verdict(data["evidence"]), "evidence": ["G1.mean", "G2.mean"]}]
    focus = data["focus"]
    return json.dumps(
        {
            "version": "2",
            "task": data["task"],
            "steps": data["tools"],
            "guidance": data["guidance"],
            "charts": [focus] + [c for c in data["charts"] if c != focus],
            "conclusions": facts,
            "limitation": "no_causality",
            "review": False,
        }
    )


def verify(text, data):
    require(isinstance(text, str) and len(text.encode()) <= 2048, "建议超限")
    a = Advice.model_validate(json.loads(text, object_pairs_hook=unique))
    require(
        a.task == data["task"]
        and a.steps[0] == data["tools"][0]
        and len(set(a.steps)) == len(a.steps)
        and set(a.steps) <= set(data["tools"])
        and a.guidance == data["guidance"]
        and a.charts[0] == data["focus"]
        and set(a.charts) <= set(data["charts"])
        and len(set(a.charts)) == len(a.charts),
        "任务、工具或图表与审批范围冲突",
    )
    evidence = data.get("evidence")
    require(bool(a.conclusions) == bool(evidence), "缺少证据或无依据的事实")
    message = "仅规划，无数据事实"
    if evidence:
        c = a.conclusions[0]
        require(
            c.evidence == ["G1.mean", "G2.mean"] and c.template == verdict(evidence),
            "证据引用或比较关系与本地复算不符",
        )
        x, y = evidence
        sign = {"first_higher": ">", "second_higher": "<", "equal": "="}[c.template]
        message = f"本机已复核 G1.mean {x['value']} HV (n={x['n']}) {sign} G2.mean {y['value']} HV (n={y['n']})"
    caution = "不支持因果推断" if a.limitation == "no_causality" else "需检查抽样代表性"
    return {
        "chart": a.charts[0],
        "recommend": a.charts,
        "steps": a.steps,
        "review": a.review,
        "summary": GUIDANCE[data["focus"]][1]
        + " · "
        + message
        + " · "
        + caution
        + (" · 请人工复核" if a.review else ""),
        "labels": [NAMES[k] for k in a.charts],
    }


def digest(req):
    return hashlib.sha256(json.dumps(req, sort_keys=True).encode()).hexdigest()


def prepare(state, adapter, mode, approved):
    state.pop("grant", None)
    req = envelope(state, adapter, mode, approved)
    ticket = secrets.token_urlsafe()
    state["grant"] = (
        ticket,
        time.monotonic() + 60,
        state["revision"],
        digest(req),
        mode,
        tuple(approved),
        state["file_id"],
    )
    return {"request": req, "ticket": ticket, "digest": digest(req)}


async def send(state, adapter, ticket, approved):
    grant = state.pop("grant", None)
    require(
        grant
        and len(grant) == 7
        and approved is True
        and ticket == grant[0]
        and time.monotonic() < grant[1]
        and grant[2] == state["revision"]
        and grant[6] == state["file_id"],
        "授权已失效",
    )
    req = envelope(state, adapter, grant[4], list(grant[5]))
    require(digest(req) == grant[3], "目标或载荷变化")
    state["sent"] = "已尝试发送，送达未知" if adapter.live else "本机模拟，未外发"
    try:
        text = await adapter.send(req)
        if adapter.live:
            state["sent"] = "已外发规划元数据"
        return verify(text, json.loads(req["body"]["messages"][1]["content"]))
    except Review:
        raise
    except Exception as exc:
        raise Review("响应无效或请求超时，未重发。本地结果已保留。") from exc
