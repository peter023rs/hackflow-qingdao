from typing import Literal

from ..contracts import Failure, Record, Ref, uid
from ..registry import Registry
from .datasets import ROOT, save
from .metrics import Metrics, audit, compute, identical, pairs, scatter
from .policy import RISK, Detection, FieldInfo, Policy, advise, role, rules


class Inspection(Record):
    version: str
    fmt: str
    count: int
    unit: str
    types: dict[str, str]
    issues: dict[str, int]


class Mask(Record):
    masked_id: Ref


class Check(Record):
    passed: bool


class Report(Record):
    task_id: Ref
    version: str
    sha256: str
    scenario: str
    backend: str
    decisions: str
    before: Metrics
    after: Metrics
    evidence: list[Ref]
    export_allowed: Literal[False] = False


class Project:
    def __init__(self, table, project_id="demo", root=ROOT):
        self.table = table
        self.project_id = project_id
        self.key = uid("file")
        self.root = root
        self.aliases = {}
        self.reports = {}

    def alias(self, kind, value):
        return self.aliases.setdefault((kind, value), uid("alias"))

    def __call__(self, project_id):
        r = Registry()
        t = self.table
        state = {}

        def check(ok):
            if not ok:
                raise Failure("InvalidReference")

        def file(key):
            check(project_id == self.project_id and key == self.key)

        def tool(desc, write=False):
            return r.tool(
                description=desc,
                permission="local_write" if write else "local_read",
                version="scientific.1",
                team="ML",
                timeout=90,
            )

        @tool("检查数值表")
        def inspect_dataset(file_id: Ref) -> Inspection:
            file(file_id)
            return Inspection(
                version=t.version,
                fmt=t.fmt,
                count=len(t.rows),
                unit=t.unit,
                types={
                    h: "number"
                    if role(h) in ("measurement", "prediction")
                    or h in ("calc_uncertainty", "exp_uncertainty")
                    else "text"
                    for h in t.headers
                },
                issues={
                    "malformed": t.bad,
                    "missing": sum(None in item for item in pairs(t)),
                },
            )

        @tool("识别列风险")
        async def detect_sensitive_data(file_id: Ref) -> Detection:
            file(file_id)
            state["advice"] = await advise(r.model, r.question, t.headers, t.unit)
            state["detection"] = Detection(
                fields={
                    h: FieldInfo(
                        role=role(h),
                        risk=RISK[role(h)],
                        basis="列名及单位" if role(h) != "unknown" else "未声明",
                    )
                    for h in t.headers
                }
            )
            return state["detection"]

        @tool("生成字段策略")
        def generate_masking_plan(file_id: Ref, question: str) -> Policy:
            file(file_id)
            safe = rules(question, t.headers, t.unit)
            state["plan"] = Policy(
                plan_id=uid("plan"),
                actions=safe.actions,
                review=safe.review or state["advice"] != safe,
                source="spark+rules" if r.model else "rules",
            )
            return state["plan"]

        @tool("执行投影与项目内别名化", True)
        def anonymize_dataset(file_id: Ref, plan_id: Ref) -> Mask:
            file(file_id)
            plan = state["plan"]
            check(not plan.review and plan.plan_id == plan_id)
            state["id"] = uid("masked")
            state["masked"] = project_rows(self, plan)
            return Mask(masked_id=state["id"])

        @tool("核对行与数值完整性")
        def validate_anonymization(masked_id: Ref) -> Check:
            check(masked_id == state["id"])
            state["valid"] = validate(self, state["masked"], state["plan"])
            return Check(passed=state["valid"])

        @tool("仅从处理后表复算")
        def analyze_masked(masked_id: Ref) -> Metrics:
            check(state["valid"] and masked_id == state["id"])
            data = state["masked"]
            state["batches"] = []
            for h, labels in data["cols"].items():
                if role(h) != "batch":
                    continue
                for label in dict.fromkeys(labels):
                    sub = [row for k, row in zip(labels, data["pairs"], strict=True) if k == label]
                    # 报告保持分组顺序，不落盘任何别名或映射。
                    state["batches"].append(
                        compute(sub, data["unit"], 0).model_dump()
                        if any(None not in row for row in sub)
                        else {"n": 0, "missing": len(sub)}
                    )
            return compute(data["pairs"], data["unit"], data["bad"])

        @tool("保存本地报告", True)
        def save_result(result: Report) -> Check:
            check(
                state["valid"]
                and not result.export_allowed
                and identical(result.before, result.after)
            )
            dest = self.root / "outputs" / result.task_id
            dest.mkdir(parents=True, exist_ok=False)
            save(dest / "policy.json", state["plan"].model_dump())
            save(dest / "risk.json", state["detection"].model_dump())
            save(
                dest / "simulation_labels.json",
                {
                    "source": "本机合成标记，不是商业秘密真值",
                    "labels": {
                        h: "模拟敏感"
                        for h in t.headers
                        if all(str(row[h]).startswith("RV_PRIVATE_") for row in t.rows)
                    },
                },
            )
            save(dest / "local_report.json", result.model_dump())
            if state["batches"]:
                save(
                    dest / "batches.json",
                    {"export_allowed": False, "groups": state["batches"]},
                )
            save(
                dest / "preview.json",
                {
                    "export_allowed": False,
                    "version": t.version,
                    "statistics": result.after.model_dump(),
                },
            )
            (dest / "scatter.svg").write_text(
                scatter(state["masked"]["pairs"], t.unit), encoding="utf8"
            )
            m = result.after
            (dest / "summary.md").write_text(
                f"# {t.version} · 本地复算\n\n{result.scenario}。{result.decisions}。\n\n有效配对 {m.n}，缺失 {m.missing}，坏行 {m.invalid}。单位 {m.unit}。\n\nMAE {m.mae:.6f}，RMSE {m.rmse:.6f}，平均偏差（计算减实测）{m.bias:.6f}。\n\n原表独立复核通过。精确数对可能被反查，图表仅限本地。禁止外发。",
                encoding="utf8",
            )
            self.reports[result.task_id] = result
            return Check(passed=True)

        return r


def project_rows(project, plan):
    t = project.table
    cols = {}
    for k, a in plan.actions.items():
        if a == "alias":
            cols[k] = [project.alias(role(k), row[k]) for row in t.rows]
        elif a == "keep_local" and role(k) == "structure":
            cols[k] = [row[k] for row in t.rows]
    return {"pairs": pairs(t), "unit": t.unit, "bad": t.bad, "cols": cols}


def validate(project, masked, plan):
    t = project.table
    if (
        set(masked) != {"pairs", "cols", "unit", "bad"}
        or masked["unit"] != t.unit
        or masked["bad"] != t.bad
    ):
        return False
    if masked["pairs"] != pairs(t) or set(plan.actions) != set(t.headers):
        return False
    expected = {
        k
        for k, a in plan.actions.items()
        if a == "alias" or (role(k) == "structure" and a == "keep_local")
    }
    if set(masked["cols"]) != expected:
        return False
    for k, col in masked["cols"].items():
        if len(col) != len(t.rows):
            return False
        for value, row in zip(col, t.rows, strict=True):
            if plan.actions[k] == "alias":
                if value != project.aliases.get((role(k), row[k])) or value == row[k]:
                    return False
            elif value != row[k] or any(v in value for v in ("备注", ";", "\n", " ")):
                return False
    if any("RV_PRIVATE_" in v for col in masked["cols"].values() for v in col):
        return False
    if any(role(k) not in {"id", "batch", "structure"} for k in masked["cols"]):
        return False
    return all(
        plan.actions[k] == "keep_local"
        for k in project.table.headers
        if role(k) in {"measurement", "prediction"}
    )


async def run_scientific(task):
    p = task.agent.factory
    r = task.executor.registry
    req = task.request
    if req.file_ids != [p.key] or req.project_id != p.project_id:
        raise Failure("Forbidden")
    r.question = req.user_query
    r.model = task.agent.model if task.agent.config.backend == "spark" else None
    if r.model and not await r.model.health_check():
        raise Failure("SparkUnavailable")

    def review(reason):
        task.status = "needs_review"
        task.emit("task", task.status, "数值任务需要复核", error_type=reason)

    args = {"file_id": p.key}
    await task.execute("inspect_dataset", **args)
    try:
        await task.execute("detect_sensitive_data", **args)
    except Failure:
        return review("InvalidAdvice")
    plan = await task.execute("generate_masking_plan", **args, question=req.user_query)
    if plan.review:
        return review("PolicyConflict")
    mask = await task.execute("anonymize_dataset", {"local_write"}, **args, plan_id=plan.plan_id)
    ref = mask.model_dump()
    if not (await task.execute("validate_anonymization", **ref)).passed:
        return review("ProjectionMismatch")
    after = await task.execute("analyze_masked", **ref)
    before = audit(p.table)
    if not identical(before, after):
        return review("AuditMismatch")
    report = Report(
        task_id=task.id,
        version=p.table.version,
        sha256=p.table.sha,
        scenario="公开测量数据 + 模拟保密场景"
        if p.table.version not in {"local", "demo"}
        else "本地输入 + 模拟保密场景",
        backend=task.agent.config.backend,
        decisions="程序固定七步，"
        + ("Spark 建议列角色与策略，规则核对" if r.model else "规则确定列角色与策略"),
        before=before,
        after=after,
        evidence=list(task.evidence),
    )
    await task.execute("save_result", {"local_write"}, result=report)
    task.status = "completed"
    task.emit("task", task.status, "本地复算完成，禁止外发")
