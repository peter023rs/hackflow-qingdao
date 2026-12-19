import asyncio
import json
import math
import re
import secrets
import threading
import time
from contextvars import ContextVar
from decimal import ROUND_HALF_UP, Decimal, localcontext

import httpx

from agent_harness.contracts import Config
from agent_harness.e2 import bind, predict
from agent_harness.scientific.datasets import number
from agent_harness.scientific.e_flow import execute
from agent_harness.scientific.e_policy import CUES, UNITS, classify, norm, policy_e1
from agent_harness.spark import Probe, Spark

from .plots import charts
from .tables import Review, require

SLOT = threading.Lock()
TRACE = ContextVar("trace", default=None)


def note(**fields):
    if TRACE.get() is not None:
        TRACE.get().update(fields)


async def observed(root, channel, engine, coro):
    record = {"source": channel, "engine": engine, "calls": []}
    marker = TRACE.set(record)
    started = time.perf_counter()
    try:
        ret = await coro
        record["status"] = "review" if isinstance(ret, dict) and ret.get("review") else "ok"
        return ret
    except BaseException as e:
        record["status"] = type(e).__name__
        raise
    finally:
        TRACE.reset(marker)
        record["total_ms"] = round((time.perf_counter() - started) * 1000, 2)
        if root:
            (root / ("trace-" + secrets.token_hex(8) + ".json")).write_text(
                json.dumps(record, indent=2)
            )


class LocalModel(Spark):
    async def health_check(self):
        if self.name != "spark-x26":
            return await super().health_check()
        try:
            async with httpx.AsyncClient(trust_env=False, timeout=4) as client:
                r = await client.get(self.url.removesuffix("/v1") + "/health")
                models = await client.get(self.url + "/models")
                return (
                    r.status_code == models.status_code == 200
                    and r.json()["status"] == "ok"
                    and any(m["id"] == self.name for m in models.json()["data"])
                )
        except (httpx.HTTPError, ValueError, KeyError, TypeError):
            return False

    async def constrained(self, messages, schema):
        stage = {
            "stage": schema.__name__,
            "alias": self.name,
            "strict": True,
            "temperature": 0,
            "thinking": False if self.name == "spark-x26" else None,
        }
        if TRACE.get() is not None:
            TRACE.get()["calls"].append(stage)
        start = time.perf_counter()
        try:
            text = await super().constrained(messages, schema)
            value = schema.model_validate_json(text, strict=True)
            stage.update(valid=True, finish="stop")
            if schema.__name__ == "Selection":
                stage["pair"] = {
                    k: v if v in ("C1", "C2", "?") else "invalid"
                    for k, v in value.model_dump().items()
                }
            elif schema.__name__ in ("Intent", "Safety"):
                stage.update(value.model_dump())
            return value.model_dump_json()
        finally:
            stage["ms"] = round(1000 * (time.perf_counter() - start))

    async def request(self, messages, **options):
        llama = self.name == "spark-x26"
        require(
            sum(len(m["content"].encode()) for m in messages) + 1100 <= (8192 if llama else 4096),
            "请求超出本地模型保守上下文预算",
        )
        if llama:
            options["chat_template_kwargs"] = {"enable_thinking": False}
        async with httpx.AsyncClient(trust_env=False, timeout=self.timeout) as client:
            r = await client.post(
                self.url + "/chat/completions",
                json=dict(
                    model=self.name,
                    messages=messages,
                    temperature=0,
                    max_tokens=768,
                    **options,
                ),
            )
            r.raise_for_status()
            body = r.json()
            c = body["choices"][0]
            require(
                body["model"] == self.name and c["finish_reason"] == "stop",
                "模型名不符或生成被截断",
            )
            return c["message"]


async def model_for(port):
    require(port in ("8080", "18088"))
    model = LocalModel(
        Config(
            base_url=f"http://127.0.0.1:{port}/v1",
            model_name="spark-x26" if port == "18088" else "Spark-X2.6-4B",
            model_timeout=45,
        )
    )
    require(await model.health_check(), "本机服务未运行或模型名不匹配，未切换模式")
    try:
        Probe.model_validate_json(
            await model.constrained(
                [{"role": "user", "content": "返回 JSON，marker 为 RV42"}], Probe
            )
        )
    except (httpx.HTTPError, ValueError, TypeError, KeyError, IndexError, TimeoutError):
        raise Review("本机结构化输出探测失败或超时")
    return model


ROLES = {
    "id": "标识",
    "name": "材料名称",
    "internal": "人员或项目",
    "batch": "批次",
    "text": "路径、配方或备注",
    "structure": "结构",
    "aux": "辅助量",
    "unknown": "未知",
    "measurement": "实测",
    "prediction": "预测",
}
PAIR = ["measurement", "prediction"]


def fields(table):
    result = []
    for h in table["grid"][0]:
        r = classify(h)
        sensitive = any(
            re.search(p, norm(h).replace("_", " ")) for k, p in CUES.items() if k not in PAIR
        ) or re.search(
            r"样品|姓名|人员|工号|编号|秘钥|密钥|配比|原料|人员|员工|用户|地址|邮箱|电话|配方|文件|批号|批次|样本号|姓名|(?:^|[^a-z])(?:id|name|sample|formula|recipe|email|user|file|person|password|key|code|notes?)(?:[^a-z]|$)",
            norm(h),
        )
        allowed = r in PAIR or r == "unknown" and bool(re.fullmatch("[a-zA-Z]{1,5}[0-9]{0,4}", h))
        result.append(
            {
                "name": h,
                "role": ROLES.get(r, "其他"),
                "choice": r if r in PAIR and not sensitive else "",
                "options": [] if sensitive or not allowed else PAIR if r == "unknown" else [r],
            }
        )
    return result


def read_claim(q, stats, absolute_sum=None):
    """Compare once at the reported scale; keep v1 Claim unchanged."""
    unknown = (None, "无法比较 · 请提供唯一、同单位、同口径的 MAE 十进制声明")
    n = stats.get("n", 0)
    if (
        n <= 0
        or not stats.get("unit")
        or len(re.findall(r"(?<![a-z])MAE(?![a-z])", q, re.IGNORECASE)) != 1
        or re.search("加权|归一|标准化|百分|相对|分组|中位|weighted", q, re.IGNORECASE)
    ):
        return unknown
    m = re.search(
        r"MAE\s*(?:为|是|等于|=|:|：)\s*([0-9]{1,12}(?:\.[0-9]{1,10})?)\s*(HV|nm|K|W/\(m·K\)|纳米|维氏硬度|瓦每米开尔文)(?![A-Za-z0-9_/%·²³])",
        q,
        re.IGNORECASE,
    )
    if not m or UNITS.get(norm(m[2])) != stats["unit"]:
        return unknown
    text = m[1]
    wanted = Decimal(text)
    with localcontext() as ctx:
        ctx.prec = 4400
        total = absolute_sum if absolute_sum is not None else Decimal(str(stats["mae"])) * n
        exact = total == wanted * n
        rounded = (total / n).quantize(
            Decimal(1).scaleb(wanted.as_tuple().exponent), rounding=ROUND_HALF_UP
        )
    outcome = "完全一致" if exact else "按声明精度一致" if rounded == wanted else "不一致"
    return {
        "claimed": float(wanted),
        "actual": stats["mae"],
        "matches": rounded == wanted,
        "unit": stats["unit"],
    }, f"声称 {text}，复算 {rounded:f}，{outcome}"


async def analyze(table, question, unit, choices, engine, exclude=False, *, factory=model_for):
    require(
        isinstance(question, str) and 0 < len(question.strip()) <= 1000,
        "请填写分析问题，最多 1000 字",
    )
    require(unit in ("HV", "nm", "K", "W/(m·K)"), "请确认两列共同单位")
    fs = fields(table)
    require(
        type(choices) is list
        and all(isinstance(c, str) for c in choices)
        and len(choices) == len(fs)
        and all(not c or c in f["options"] for f, c in zip(fs, choices)),
        "不可将敏感列、辅助量或相反角色用于配对",
    )
    require(all(choices.count(k) == 1 for k in PAIR), "请各选唯一的实测列和预测列")
    headers = [fs[choices.index(k)]["name"] for k in PAIR]
    d = {h: ROLES[r] for h, r in zip(headers, PAIR) if classify(h) == "unknown"}
    plan = policy_e1(headers, question, unit, d)
    require(not plan["review"], plan["reason"])
    require(
        re.search(
            r"误差|对比|比较|复算|预测|实测|偏差|残差|散点|分布|配对|核验|mae|rmse|bias|r²|r2|error|scatter",
            question,
            re.IGNORECASE,
        ),
        "请明确提出配对误差或绘图问题",
    )
    require(plan["goal"] == "error", "当前仅支持配对误差分析，请单独提出误差问题")
    for h in headers:
        for pattern, expected in [
            ("硬度|hardness", "HV"),
            ("温度|temperature", "K"),
            ("热导率|导热系数", "W/(m·K)"),
        ]:
            require(
                not re.search(pattern, norm(h)) or expected == unit,
                "物理量与指定单位不匹配",
            )
        s = norm(h).replace("w/(m·k)", "")
        require(
            not re.search(
                r"微米|毫米|厘米|英寸|摄氏|°|(?<![a-z])(?:pa|psi|bar|kg|ft|inch|h[rb]c?|g|mg|ppm|％|%)(?![a-z])",
                s,
            ),
            "字段单位冲突或不支持",
        )
    rows = []
    points = []
    missing = []
    invalid = []
    valid = []
    for line, row in zip(table["lines"], table["grid"][1], strict=True):
        try:
            pair = [number(row[h], line) for h in headers]
            if any(x is not None and (abs(x) > 1e70 or 0 < abs(x) < 1e-70) for x in pair):
                raise ValueError
        except ValueError:
            invalid.append(line)
            continue
        if None in pair:
            missing.append(line)
        else:
            points.append(pair)
            valid.append(line)
        rows.append({h: row[h] for h in headers})
    audit = {"valid": valid, "missing": missing, "invalid": invalid}
    if not points or invalid and exclude is not True:
        return {
            "review": True,
            "lines": audit,
            "claim_check": None,
            "verdict": "无法比较",
            "claim": "无法比较",
            "reason": "无法比较 · 无有效配对，请检查缺失及非法值"
            if not points
            else "存在非法、超范围或非有限值，请核对行号并明确确认剔除",
        }
    grid = headers, rows, 0
    note(preselected=2)
    raw = None
    timing = {"queue_ms": 0, "inference_ms": 0}
    if engine != "rules":
        require(not table["suspect"], "含疑似指令，禁止提交模型")
        start = time.perf_counter()
        while not SLOT.acquire(False):
            require(time.perf_counter() - start < 5, "本机模型繁忙，请稍后重试")
            await asyncio.sleep(0.05)
        try:
            ready = time.perf_counter()
            timing["queue_ms"] = round(1000 * (ready - start))
            async with asyncio.timeout(96):
                model = await factory(engine)
                response = await predict(model, "E2", grid, question, unit, d)
            timing["inference_ms"] = round(1000 * (time.perf_counter() - ready))
            note(**timing, e2_ms=response["ms"])
            if "error" in response:
                raise RuntimeError(response["error"])
            raw = bind(headers, question, unit, d, response)
        finally:
            SLOT.release()
    out = await execute(grid, question, unit, d, raw)
    note(host=out["status"], tools=out["tools"])
    require(
        out["status"] == "completed" and len(out["tools"]) == 7 and out["export_allowed"] is False,
        out["reason"] or "E2 未完成验证",
    )
    stats = out["preview"]["statistics"]
    require(
        stats["n"] == len(points) and stats["missing"] == len(missing) and stats["unit"] == unit,
        "配对计数或单位不一致",
    )
    mean = math.fsum(x for x, y in points) / len(points)
    total = math.fsum((x - mean) ** 2 for x, y in points)
    squared = math.fsum((y - x) ** 2 for x, y in points)
    stats.update(
        invalid=len(invalid),
        r2=1 - squared / total if total and len({x for x, y in points}) > 1 else None,
    )
    with localcontext() as ctx:
        ctx.prec = 4400
        absolute = sum(
            abs(Decimal(row[headers[1]]) - Decimal(row[headers[0]]))
            for row in rows
            if all(number(row[h], 0) is not None for h in headers)
        )
        mean_error = absolute / len(points)
    check, message = read_claim(question, stats, absolute)
    statement = ""
    if check:
        value = message.split("，")[0].split()[1]
        digits = len(value.partition(".")[2])
        statement = f" · MAE {value} {unit}，按 {digits} 位小数四舍五入（ROUND_HALF_UP）"
    verdict = message.split("，")[-1] if check else "无法比较"
    return {
        "review": False,
        "claim_check": check,
        "engine": engine,
        "timing": timing,
        "lines": audit,
        "metrics": stats,
        "tools": out["tools"],
        "charts": charts(points, unit, verdict),
        "verdict": verdict,
        "task": "paired_error",
        "claim": message,
        "basis": f"Σ|预测−实测| = {absolute:.14g} {unit} ÷ {len(points)} = {mean_error:.14g} {unit}{statement}",
        "dropped": len(fs) - 2,
        "export_allowed": False,
    }
