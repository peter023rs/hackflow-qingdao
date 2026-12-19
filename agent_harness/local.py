"""单项目访谈工具工厂。原文仅在注册快照和本地处理函数中可用。"""

from pathlib import Path
from typing import Literal

from .contracts import Failure, LocalResult, Record, Ref, uid
from .interview import Analysis, Span, analyze, detect, plan_ranges, replace, verify
from .registry import Registry


class Rules:
    name = "rules"


class Inspection(Record):
    lines: int


class Detection(Record):
    spans: list[Span]
    review: list[str]


class Policy(Record):
    plan_id: Ref
    ranges: list[Span]


class Copy(Record):
    masked_id: Ref
    version: Literal["interview.v2"] = "interview.v2"


class Verification(Record):
    passed: bool
    review: list[str]


class Saved(Record):
    report_id: Ref


class LocalProject:
    def __init__(self, root, project_id):
        self.root = Path(root).resolve(strict=True)
        self.project_id = project_id
        self.files = {}
        self.copies = {}
        self.reports = {}

    def register(self, relative):
        path = Path(relative)
        if path.anchor or ".." in path.parts or ":" in str(path) or path.suffix.lower() != ".txt":
            raise ValueError("请选择项目内相对 TXT 路径")
        source = (self.root / path).resolve(strict=True)
        if (
            not source.is_relative_to(self.root)
            or not source.is_file()
            or source.stat().st_size > 65536
        ):
            raise ValueError("文件越界或超过 64 KiB")
        data = source.read_text(encoding="utf-8-sig")
        if not data.strip() or "\0" in data:
            raise ValueError("文本无效")
        key = uid("file")
        self.files[key] = data.splitlines()
        return key

    def __call__(self, project_id):
        r = Registry()
        r.model = None
        r.question = ""
        state = {}

        def tool(description, write=False):
            return r.tool(
                team="ML",
                version="2.0",
                description=description,
                permission="local_write" if write else "local_read",
                timeout=180,
            )

        def require(ok):
            if not ok:
                raise Failure("InvalidReference")

        def original(key):
            require(project_id == self.project_id and key in self.files)
            return self.files[key]

        @tool("读取访谈结构")
        def inspect_dataset(file_id: Ref) -> Inspection:
            return Inspection(lines=len(original(file_id)))

        @tool("识别本地敏感范围")
        async def detect_sensitive_data(file_id: Ref) -> Detection:
            spans, flags = await detect(original(file_id), r.model, r.question)
            state.update(file=file_id, spans=spans, flags=flags)
            return Detection(spans=spans, review=flags)

        @tool("生成本地替换策略")
        def generate_masking_plan(file_id: Ref) -> Policy:
            require(file_id == state["file"] and not state["flags"])
            state["plan"] = uid("plan")
            state["spans"] = plan_ranges(original(file_id), state["spans"], r.question)
            return Policy(plan_id=state["plan"], ranges=state["spans"])

        @tool("生成脱敏副本", True)
        def anonymize_dataset(file_id: Ref, plan_id: Ref) -> Copy:
            require(file_id == state["file"] and plan_id == state["plan"])
            state["id"] = uid("masked")
            state["copy"] = replace(original(file_id), state["spans"])
            return Copy(masked_id=state["id"])

        @tool("核验残留标识及关键语义")
        def validate_anonymization(masked_id: Ref) -> Verification:
            require(masked_id == state["id"])
            ok = verify(original(state["file"]), state["spans"], state["copy"])
            if ok:
                self.copies[masked_id] = tuple(state["copy"])
            return Verification(passed=ok, review=[] if ok else ["残留标识或语义变化"])

        @tool("分析已核验片段")
        async def analyze_masked(masked_id: Ref) -> Analysis:
            require(masked_id == state["id"] and masked_id in self.copies)
            segments = {
                f"L{i}": line for i, line in enumerate(self.copies[masked_id], 1) if line.strip()
            }
            return await analyze(segments, r.model, r.question)

        @tool("生成本地报告", True)
        def save_result(result: LocalResult) -> Saved:
            require(
                result.masked_id == state["id"]
                and result.masked_id in self.copies
                and result.verified
                and not result.review
            )
            self.reports[result.task_id] = result
            return Saved(report_id=result.task_id)

        return r

    def export_local(self, task_id):
        """只写项目内全新任务目录，拒绝覆盖或复用目录。"""
        report = self.reports[task_id]
        directory = self.root / task_id
        directory.mkdir(mode=0o700)
        for name, text in [
            ("masked.txt", "\n".join(self.copies[report.masked_id])),
            ("report.json", report.model_dump_json(indent=2)),
        ]:
            with (directory / name).open("x", encoding="utf-8") as f:
                f.write(text + "\n")
        return directory


async def run_local(task):
    req = task.request
    cfg = task.agent.config
    registry = task.executor.registry
    registry.model = task.agent.model if cfg.backend == "spark" else None
    # 只传递预定义研究维度，避免用户在提问中重复输入身份信息。
    registry.question = (
        "、".join(
            k
            for k in (
                "休学",
                "导师",
                "工时",
                "睡眠",
                "支持",
                "焦虑",
                "压力",
                "年级",
                "年龄",
                "专业",
                "时间",
                "地点",
            )
            if k in req.user_query
        )
        or "学习与生活经历"
    )
    task.local = LocalResult(task_id=task.id, backend=cfg.backend)

    def review(items):
        task.local = task.local.model_copy(update={"review": items, "verified": False})
        task.status = "needs_review"
        task.emit("task", task.status, "需人工复核，已停止后续处理")

    if len(req.file_ids) != 1:
        raise Failure("SelectOneProjectFile")
    args = {"file_id": req.file_ids[0]}
    inspection = await task.execute("inspect_dataset", **args)
    if registry.model and not await registry.model.health_check():
        raise Failure("SparkUnavailable")
    try:
        found = await task.execute("detect_sensitive_data", **args)
        if found.review:
            return review(found.review)
        plan = await task.execute("generate_masking_plan", **args)
        masked = await task.execute(
            "anonymize_dataset", {"local_write"}, **args, plan_id=plan.plan_id
        )
        ref = {"masked_id": masked.masked_id}
        task.local = task.local.model_copy(update=ref)
        check = await task.execute("validate_anonymization", **ref)
        if not check.passed or check.review:
            return review(check.review or ["核验失败"])
        analysis = await task.execute("analyze_masked", **ref)
        if analysis.review:
            return review(analysis.review)
        refs = {i for t in analysis.themes for i in t.support + t.contrary} | {
            i for k in analysis.keywords for i in k.segments
        }
        if refs - {f"L{i}" for i in range(1, inspection.lines + 1)}:
            return review(["引用越界"])
        task.local = LocalResult(
            task_id=task.id,
            backend=cfg.backend,
            verified=True,
            **ref,
            **analysis.model_dump(),
            evidence_ids=sorted(refs, key=lambda x: int(x[1:])),
        )
        await task.execute("save_result", {"local_write"}, result=task.local)
    except Failure as exc:
        if str(exc) in {"ToolError", "InvalidOutput", "Timeout", "RejectedInput"}:
            return review(["本地工具或模型输出未通过校验"])
        raise
    task.status = "completed"
    task.emit("task", task.status, "本地报告已生成，仅限本地使用")
