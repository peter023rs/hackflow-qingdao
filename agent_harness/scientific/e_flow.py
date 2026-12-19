"""Prompt E local task factory. The model never receives the table or tool handles."""

from .. import Config, ResearchAgent
from ..contracts import Failure, Ref, uid
from ..registry import Registry
from .datasets import Table
from .e_policy import gate, policy_e1, screen
from .metrics import Metrics, compute, identical, scatter
from .policy import RISK, Detection, FieldInfo, Policy
from .workflow import Check, Inspection, Mask, Project, Report, project_rows, validate


class Material(Project):
    def __init__(self, grid, question, unit, dictionary, raw):
        headers, rows, bad = grid
        self.plan = policy_e1(headers, question, unit, dictionary)
        roles = self.plan["roles"]
        self.quality = screen(rows, bad, roles)
        self.reason = gate(self.plan, raw, self.quality)
        self.result = {}
        self.chart = ""
        self.raw = raw
        # Bind by validated role, keeping only the two numbers and requested batch.
        mapping = {
            "measurement": "measured",
            "prediction": "predicted",
            "batch": "batch",
        }
        bind = {
            mapping[r]: h
            for h, r in roles.items()
            if r in mapping and self.plan["actions"][h] in ("keep_local", "alias")
        }
        records = (
            []
            if self.reason
            else [
                dict({k: row[h] for k, h in bind.items()}, __line__=i)
                for i, row in enumerate(rows, 1)
            ]
        )
        super().__init__(
            Table(
                "material",
                self.plan["unit"] or "unknown",
                list(bind),
                records,
                "local",
                bad,
                "grid",
            )
        )
        self.grid = grid

    def __call__(self, project_id):
        reg = Registry()
        state = {}
        t = self.table

        def check(ok):
            if not ok:
                raise Failure("InvalidReference")

        def tool(desc, write=False):
            return reg.tool(
                description=desc,
                permission="local_write" if write else "local_read",
                version="material.3",
                team="ML",
                timeout=30,
            )

        @tool("核查输入")
        def inspect_dataset(file_id: Ref) -> Inspection:
            check(project_id == self.project_id and file_id == self.key)
            return Inspection(
                version=t.version,
                fmt=t.fmt,
                count=len(self.grid[1]),
                unit=t.unit,
                types={},
                issues=self.quality["counts"],
            )

        @tool("核对字段与单元格风险")
        def detect_sensitive_data(file_id: Ref) -> Detection:
            check(file_id == self.key)
            return Detection(
                fields={
                    str(i): FieldInfo(role=r, risk=RISK[r], basis="列名与字段说明")
                    for i, r in enumerate(self.plan["roles"].values(), 1)
                }
            )

        @tool("校验操作与权限")
        def generate_masking_plan(file_id: Ref, question: str) -> Policy:
            check(file_id == self.key and question == reg.question)
            state["plan"] = Policy(
                plan_id=uid("plan"),
                actions={k: "alias" if k == "batch" else "keep_local" for k in t.headers},
                review=bool(self.reason),
                source="spark+rules" if self.raw is not None else "rules",
            )
            return state["plan"]

        @tool("本地投影与批次别名", True)
        def anonymize_dataset(file_id: Ref, plan_id: Ref) -> Mask:
            plan = state["plan"]
            check(file_id == self.key and plan_id == plan.plan_id and not plan.review)
            state["data"] = project_rows(self, plan)
            state["key"] = uid("masked")
            return Mask(masked_id=state["key"])

        @tool("校验投影")
        def validate_anonymization(masked_id: Ref) -> Check:
            check(masked_id == state["key"])
            state["ok"] = validate(self, state["data"], state["plan"])
            return Check(passed=state["ok"])

        @tool("复算误差")
        def analyze_masked(masked_id: Ref) -> Metrics:
            check(state["ok"] and masked_id == state["key"])
            pairs = state["data"]["pairs"]
            labels = state["data"]["cols"].get("batch", [])
            state["groups"] = []
            for alias in dict.fromkeys(labels):
                sub = [x for k, x in zip(labels, pairs, strict=True) if k == alias]
                state["groups"].append(compute(sub, t.unit, 0).model_dump())
            return compute(pairs, t.unit, t.bad)

        @tool("生成本地汇总", True)
        def save_result(result: Report) -> Check:
            check(
                state["ok"] and identical(result.before, result.after) and not result.export_allowed
            )
            self.result = {
                "before": result.before.model_dump(),
                "after": result.after.model_dump(),
                "groups": state["groups"],
                "export_allowed": False,
            }
            if self.plan["goal"] == "error":
                self.chart = scatter(state["data"]["pairs"], t.unit)
            return Check(passed=True)

        return reg


async def execute(grid, q, u, d, raw=None):
    project = Material(grid, q, u, d, raw)
    agent = ResearchAgent(
        Config(tools="scientific", backend="rules", max_steps=7, retries=0),
        factory=project,
    )
    result = await agent.run(q, project.project_id, [project.key])
    events = [e.model_dump() for e in result.events]
    tools = [e.tool_name for e in result.events if e.execution_status == "ok"]
    preview = (
        {
            "export_allowed": False,
            "statistics": project.result.get("after"),
            "groups": project.result.get("groups", []),
        }
        if project.result
        else {}
    )
    return {
        "status": "inference_error" if raw and "error" in raw else result.status,
        "reason": project.reason or result.events[-1].error_type or "",
        "quality": project.quality,
        "roles": project.plan["roles"],
        "actions": project.plan["actions"],
        "goal": project.plan["goal"],
        "tools": tools,
        "events": events,
        "preview": preview,
        "chart": project.chart,
        "report": project.result,
        "export_allowed": False,
    }
