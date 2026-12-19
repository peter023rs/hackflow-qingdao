"""Additional rule tools, separate from E2 and its publication policy."""

import json
import math
import re
import statistics
from html import escape
from typing import Literal

from pydantic import BaseModel, ConfigDict

from agent_harness.scientific.datasets import number
from agent_harness.scientific.e_policy import classify, goal_of, policy_e1

from .analysis import fields
from .plots import TITLES, bounds
from .tables import load, require

NAMES = {**TITLES, "distribution": "单变量分布", "groups": "组均值与标准差"}
TASKS = {"paired_error": "配对误差", "describe": "描述统计", "compare": "分组比较"}
PUBLIC_QUESTION = "按批次比较实测硬度均值与标准差"


def public_csv(reverse=False):
    lines = ["批次,实测硬度(HV)"]
    for i, center in enumerate([124, 108] if reverse else [108, 124]):
        lines.extend(f"FAB-{i},{center + x}" for x in [-6, -4, -3, -2, -1, 0, 0, 1, 2, 3, 4, 6])
    return ("\n".join(lines) + "\n").encode("utf-8-sig")


def public_table(reverse=False):
    return load(public_csv(reverse), "csv", None)


def grouping(h):
    return classify(h) == "batch" or h in ("条件", "实验条件", "condition")


class Options(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")
    task: Literal["describe", "compare"]
    question: str
    choices: list[Literal["", "measurement", "prediction", "group"]]
    unit: Literal["HV", "nm", "K", "W/(m·K)"]
    exclude: bool


def calculate(table, options):
    o = Options.model_validate(options)
    grouped = o.task == "compare"
    require(
        0 < len(o.question.strip()) <= 1000 and goal_of(o.question) != "conflict",
        "请明确本地分析任务，禁止披露",
    )
    require(
        not re.search("MAE|RMSE|误差|残差|因果", o.question, re.IGNORECASE)
        and bool(re.search("批次|条件|分组|组间", o.question)) == grouped,
        "问题与任务不符，请核对分组或配对任务",
    )
    fs = fields(table)
    require(
        len(o.choices) == len(fs)
        and o.choices.count("group") == int(grouped)
        and sum(bool(k) for k in o.choices) == 1 + int(grouped),
        "请指定唯一数值列，分组时另选一个批次或条件列",
    )
    i = next(i for i, k in enumerate(o.choices) if k in ("measurement", "prediction"))
    role = o.choices[i]
    require(role in fs[i]["options"], "不可用敏感列作数值")
    h = fs[i]["name"]
    # Only use the E2 unit/role checks; no synthetic data or E2 decision.
    peer = "预测" if role == "measurement" else "实测"
    plan = policy_e1(
        [h, peer],
        "复算",
        o.unit,
        {h: "实测" if role == "measurement" else "预测"} if classify(h) == "unknown" else {},
    )
    require(
        not plan["review"]
        and not re.search("°|微米|毫米|摄氏|英寸|%", h)
        and ("硬度" not in h or o.unit == "HV")
        and ("温度" not in h or o.unit == "K"),
        "单位冲突或列义不明",
    )
    group = fs[o.choices.index("group")]["name"] if grouped else None
    require(not grouped or grouping(group), "仅允许批次或条件分组")
    sets = {}
    audit = {"valid": [], "invalid": [], "missing": []}
    for line, row in zip(table["lines"], table["grid"][1], strict=True):
        alias = row[group].strip() if grouped else "all"
        require(alias, "缺少分组标签，请补齐")
        subset = sets.setdefault(alias, [])
        try:
            v = number(row[h], line)
            if v is not None and abs(v) > 1e70:
                raise ValueError
        except ValueError:
            audit["invalid"].append(line)
            continue
        if v is None:
            audit["missing"].append(line)
            continue
        audit["valid"].append(line)
        subset.append(v)
    if audit["invalid"] and not o.exclude:
        return {"review": True, "lines": audit, "reason": "请复核并确认剔除非法数值"}
    require(not grouped or 2 <= len(sets) <= 8, "分组比较要求 2–8 个明确分组")
    require(all(len(v) >= 3 for v in sets.values()), "每组至少需要 3 个有效样本")
    groups = [
        {
            "alias": f"G{j}",
            "n": len(v),
            "mean": statistics.mean(v),
            "sd": statistics.stdev(v),
        }
        for j, v in enumerate(sets.values(), 1)
    ]
    values = [x for v in sets.values() for x in v]
    m = {
        "n": len(values),
        "unit": o.unit,
        "missing": len(audit["missing"]),
        "invalid": len(audit["invalid"]),
        "mean": statistics.mean(values),
        "median": statistics.median(values),
        "sd": statistics.stdev(values),
    }
    plots = {"distribution": plot(values, [], o.unit)}
    why = "直方图按等宽区间展示数值频数，未按行序推断趋势。"
    finding = f"均值 {m['mean']:.6g}，中位数 {m['median']:.6g} {o.unit}"
    if grouped:
        plots = {"groups": plot(values, groups, o.unit), **plots}
        why = "分组点表示均值，误差条为 ±1 样本标准差，不代表置信区间或因果关系。"
        finding = "　".join(f"{g['alias']} 均值 {g['mean']:.6g} {o.unit}" for g in groups)
    return {
        "task": o.task,
        "role": role,
        "engine": "rules",
        "metrics": m,
        "groups": groups if grouped else [],
        "charts": plots,
        "claim": finding,
        "basis": why,
        "review": False,
        "export_allowed": False,
        "lines": audit,
        "tools": ["group_summary" if grouped else "describe"],
        "dropped": len(fs) - 1 - int(grouped),
    }


def plot(values, groups, unit):
    svg = [
        '<svg xmlns="http://www.w3.org/2000/svg" width="760" height="420" viewBox="0 0 760 420" font-family="Microsoft YaHei,sans-serif" font-size="14" fill="#102e41"><rect width="760" height="420" fill="white"/>'
    ]

    def label(x, y, t, anchor="middle"):
        svg.append(f'<text x="{x}" y="{y}" text-anchor="{anchor}">{escape(str(t))}</text>')

    label(
        24,
        29,
        ("均值 ± 标准差 / Mean ± SD" if groups else "频数 / Count") + f"    n = {len(values)}",
        "start",
    )
    label(712, 29, f"实测或预测值 / Value ({unit})", "end")
    if groups:
        lo, hi = bounds([g["mean"] + k * g["sd"] for g in groups for k in [-1, 1]])
    else:
        a, b = bounds(values)
        bins = [0] * min(16, max(3, int(math.sqrt(len(values)))))
        for v in values:
            bins[min(len(bins) - 1, int((v - a) / (b - a) * len(bins)))] += 1
        lo, hi = 0, max(bins)

    def y(v):
        return 335 - 260 * (v - lo) / (hi - lo)

    for j in range(5):
        pos = 335 - j * 65
        svg.append(f'<path d="M110 {pos}H710" stroke="#cededb"/>')
        tick = lo + (hi - lo) * j / 4
        if groups or tick.is_integer():
            label(101, pos + 5, f"{tick:.5g}", "end")
    if groups:
        for j, g in enumerate(groups):
            x = 110 + 600 * (j + 0.5) / len(groups)
            mid = g["mean"]
            u = y(mid - g["sd"])
            v = y(mid + g["sd"])
            svg.append(
                f'<path d="M{x} {u}V{v} M{x - 8} {u}h16 M{x - 8} {v}h16" stroke="#006b60" stroke-width="2"/><circle cx="{x}" cy="{y(mid)}" r="6" fill="#006b60"/>'
            )
            label(x, 361, g["alias"])
            label(x, 383, f"n={g['n']}")
        label(410, 407, "本地组别 / Group")
    else:
        for j, n in enumerate(bins):
            w = 600 / len(bins)
            x = 110 + w * j
            svg.append(
                f'<rect x="{x + 2}" y="{y(n)}" width="{w - 4}" height="{335 - y(n)}" fill="#006b60"/>'
            )
            if n:
                label(x + w / 2, y(n) - 5, n)
        for j in range(5):
            label(110 + j * 150, 361, f"{a + j * (b - a) / 4:.5g}")
        label(410, 399, f"数值 / Value ({unit})")
    return "".join(svg) + "</svg>"


def configuration(r, chart):
    return json.dumps(
        {
            "version": 1,
            "task": r["task"],
            "engine": r["engine"],
            "unit": r["metrics"]["unit"],
            "chart": chart,
            "tools": r["tools"],
            "role": r.get("role", "measurement+prediction"),
            "missing": "omit",
            "invalid": "omit_after_review",
            "rounding": "ROUND_HALF_UP",
            "group_order": "first_seen",
            "sd_ddof": 1,
        },
        indent=2,
    )


def extra_report(r):
    m = r["metrics"]
    summaries = "".join(
        f"<p>{g['alias']} · n={g['n']} · 均值 {g['mean']:.8g} · SD {g['sd']:.8g}</p>"
        for g in r["groups"]
    )
    return f"""<!doctype html><html lang="zh"><meta charset="utf-8"><style>body{{margin:3em auto;max-width:800px;font:16px/1.8 sans-serif;color:#102e41}}svg{{width:100%;height:auto}}</style><h1>{TASKS[r["task"]]}</h1>
    本地规则 · 输入输出 {escape(m["unit"])} · 有效 {m["n"]} · 缺失 {m["missing"]} · 非法 {m["invalid"]}
    <p>仅使用选定数值及必要的组别别名，排除 {r["dropped"]} 列，缺失或无效行剔除。数据禁止外发，图形仍可能泄密。</p>
    <p>总体均值 {m["mean"]:.8g} · 中位数 {m["median"]:.8g} · 样本标准差 {m["sd"]:.8g}（分母 n−1）</p>{summaries}
    <p>{escape(r["basis"])}</p>{"".join(r["charts"].values())}</html>"""
