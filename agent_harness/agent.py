import asyncio

from .context import decide
from .contracts import Call, Config, Event, Failure, Finish, Plan, Request, Result, uid
from .mock_tools import build_tools
from .model import MockModel
from .privacy import PrivacyGuard
from .registry import Executor

READ = {"local_read"}
WRITE = {"local_write"}


class Task:
    def __init__(self, agent, request, queue):
        self.agent = agent
        self.request = request
        self.queue = queue
        self.id = uid("task")
        self.status = "running"
        self.events = []
        self.evidence = {}
        self.history = []
        self.seen = set()
        self.steps = 0
        self.executor = Executor(agent.factory(request.project_id), agent.config.retries)
        self.pending = None
        self.local = None
        self.runner = None

    def emit(self, name, status, message, **kwargs):
        event = Event(
            task_id=self.id,
            step_id=len(self.events) + 1,
            model_name=self.agent.model.name,
            tool_name=name,
            execution_status=status,
            message=message,
            **kwargs,
        )
        self.events.append(event)
        if self.queue:
            self.queue.put_nowait(event)

    def result(self):
        waiting = self.status == "waiting_confirmation"
        return Result(
            task_id=self.id,
            status=self.status,
            message=self.events[-1].message,
            events=self.events,
            local=self.local,
            evidence_ids=list(self.evidence),
            payload_id=self.pending.payload_id if waiting else None,
            preview=self.pending.payload.model_dump() if waiting else None,
        )

    async def execute(self, name, permission=READ, **kwargs):
        if (
            name
            in {
                "preview_cloud_payload",
                "request_user_confirmation",
                "submit_cloud_analysis",
                "get_cloud_result",
            }
            and not self.agent.demo
        ):
            raise Failure("CloudDisabled")
        if self.agent.config.tools in {"local-real", "scientific"}:
            self.step()
            if name in self.seen:
                raise Failure("RepeatedCall")
            self.seen.add(name)
        spec = self.executor.registry.tools[name]
        self.emit(name, "running", "正在" + spec.description)
        out = await self.executor.execute(name, kwargs, {name}, permission)
        ok = out.status == "ok"
        self.emit(
            name,
            "ok" if ok else "failed",
            spec.description + ("完成" if ok else "失败"),
            execution_time=out.elapsed,
            result_id=out.result_id,
            retry_count=out.retries,
            permission_status=out.permission,
            error_type=None if ok else out.status,
        )
        if not ok:
            raise Failure(out.status)
        self.evidence[out.result_id] = (name, out.value)
        if self.agent.config.tools in {"local-real", "scientific"}:
            return out.value
        summary = out.value.model_dump(exclude={"excerpt", "file_ids"})
        self.history.append([name, out.result_id, summary])
        return out.value

    def step(self):
        if self.steps >= self.agent.config.max_steps:
            raise Failure("StepLimit")
        self.steps += 1

    async def choose(self, choices):
        self.step()
        specs = self.executor.registry.tools
        call = await decide(
            self,
            Call,
            tools=[specs[n].schema() for n in choices],
            args=choices,
            anomalies=self.plan.anomalies,
        )
        key = (call.tool_name, tuple(sorted(call.arguments.items())))
        if key in self.seen:
            raise Failure("RepeatedCall")
        if call.tool_name not in choices or call.arguments != choices[call.tool_name]:
            raise Failure("ForbiddenDecision")
        self.seen.add(key)
        return call.tool_name, await self.execute(
            call.tool_name,
            WRITE if call.tool_name == "anonymize_dataset" else READ,
            **call.arguments,
        )

    async def start(self):
        req = self.request
        if self.agent.config.tools == "scientific":
            from .scientific.workflow import run_scientific

            return await run_scientific(self)
        if self.agent.config.tools == "local-real":
            from .local import run_local

            await run_local(self)
            return
        self.plan = await decide(self, Plan)
        if self.plan.workflow == "cloud" and not self.agent.demo:
            raise Failure("CloudDisabled")
        self.emit(
            "classify",
            "ok",
            {"local": "本地脱敏", "cloud": "端云协同模拟", "search": "资料检索"}[
                self.plan.workflow
            ],
        )
        files = await self.execute("list_project_files", project_id=req.project_id)
        ids = req.file_ids or self.agent.last.get(req.project_id, [])
        if len(ids) != 1 or ids[0] not in files.file_ids:
            raise Failure("SelectOneProjectFile")
        self.file = ids[0]
        args = {"file_id": self.file}
        await self.choose({"get_file_metadata": args})
        if self.plan.workflow == "search":
            await self.search(args)
        else:
            await self.mask(args)

    async def mask(self, args):
        pending = ["inspect_dataset", "detect_sensitive_data"]
        while pending:
            name, out = await self.choose({n: args for n in pending})
            pending.remove(name)
            if name == "detect_sensitive_data":
                self.risk = out.sensitive_count
        _, policy = await self.choose({"generate_masking_plan": args})
        _, self.masked = await self.choose(
            {"anonymize_dataset": dict(args, plan_id=policy.plan_id)}
        )
        ref = {"masked_id": self.masked.masked_id}
        _, self.check = await self.choose({"validate_anonymization": ref})
        if not self.check.passed:
            raise Failure("PrivacyCheckFailed")
        self.report = f"合成演示，发现 {self.risk} 个敏感字段，模拟脱敏验证通过。"
        if self.plan.anomalies:
            _, out = await self.choose({"detect_anomalies": ref})
            self.report += f"异常记录 {out.anomalies} 条。"
        if self.plan.workflow == "cloud":
            await self.pause()
        else:
            await self.finish()

    async def pause(self):
        preview = await self.execute("preview_cloud_payload", masked_id=self.masked.masked_id)
        self.pending = self.agent.guard.prepare(self, preview)
        ticket = await self.execute(
            "request_user_confirmation",
            {"approval"},
            payload_id=self.pending.payload_id,
        )
        if ticket.payload_id != self.pending.payload_id:
            raise Failure("InvalidTicket")
        self.status = "waiting_confirmation"
        self.emit("task", self.status, "请确认即将模拟发送的数据", permission_status="pending")

    async def submit(self, token):
        guard = self.agent.guard
        digest = guard.consume(self, token)
        ref = self.masked.masked_id
        self.check = await self.execute("validate_anonymization", masked_id=ref)
        preview = await self.execute("preview_cloud_payload", masked_id=ref)
        guard.authorize(self, preview, digest)
        job = await self.execute("submit_cloud_analysis", {"cloud_mock"}, payload=preview)
        stats = await self.execute("get_cloud_result", {"cloud_mock"}, job_id=job.job_id)
        await self.verify(stats)
        restored = await self.execute("restore_mapping", WRITE, masked_id=ref, mean=stats.mean)
        if restored.mean != stats.mean:
            raise Failure("VerificationFailed")
        self.report += f"模拟云端均值 {restored.mean}，已本地核验并还原映射。"
        await self.finish()

    async def search(self, args):
        _, hits = await self.choose({"search_documents": dict(args, query=self.request.user_query)})
        if not hits.evidence_ids:
            raise Failure("NoEvidence")
        eid = hits.evidence_ids[0]
        _, source = await self.choose({"retrieve_evidence": {"evidence_id": eid}})
        if source.evidence_id != eid:
            raise Failure("EvidenceMismatch")
        _, stats = await self.choose({"calculate_statistics": {"evidence_id": eid}})
        await self.verify(stats)
        self.report = f"合成样本均值为 {stats.mean}，来源 {self.file} / {eid}，已核验。"
        await self.finish()

    async def verify(self, stats):
        check = await self.execute("verify_results", mean=stats.mean)
        if not check.passed:
            raise Failure("VerificationFailed")

    async def finish(self):
        self.step()
        refs = list(self.evidence)
        answer = await decide(self, Finish, answer={"result": self.report, "evidence_ids": refs})
        if answer.result != self.report or answer.evidence_ids != refs:
            raise Failure("AnswerMismatch")
        self.agent.last[self.request.project_id] = [self.file]
        self.status = "completed"
        self.emit("task", self.status, self.report)

    async def drive(self, operation):
        self.runner = asyncio.current_task()
        self.emit("task", "running", "正在执行任务")
        try:
            await operation()
        except asyncio.CancelledError:
            self.status = "cancelled"
            self.emit("task", self.status, "任务已取消")
        except Exception as exc:  # noqa: BLE001 任务边界只返回标准错误码
            self.status = "failed"
            code = str(exc) if isinstance(exc, Failure) else "InternalError"
            self.emit("task", self.status, "任务已停止", error_type=code)
        finally:
            self.runner = None
            if self.queue:
                self.queue.put_nowait(None)
            self.queue = None
        return self.result()


class ResearchAgent:
    def __init__(self, config=None, *, model=None, factory=build_tools):
        self.config = config or Config()
        cfg = self.config
        self.demo = cfg.cloud == "mock-demo" and cfg.tools == "mock" and cfg.backend == "mock"
        if cfg.tools in {"local-real", "scientific"}:
            if (
                cfg.cloud != "local-only"
                or cfg.backend == "mock"
                or factory is build_tools
                or model is not None
            ):
                raise ValueError("本地工具要求注册项目、rules 或内置 spark 后端、local-only 权限")
        elif cfg.backend == "rules":
            raise ValueError("规则模式要求本地工具")
        if model is None and self.config.backend == "spark":
            from .spark import Spark

            model = Spark(self.config)
        if cfg.backend == "rules":
            from .local import Rules

            model = Rules()
        self.model = model or MockModel()
        self.factory = factory
        self.tasks = {}
        self.guard = PrivacyGuard()
        self.last = {}

    def create(self, user_query, project_id, file_ids=None, queue=None):
        request = Request(
            user_query=user_query,
            project_id=project_id,
            file_ids=[] if file_ids is None else file_ids,
        )
        task = Task(self, request, queue)
        self.tasks[task.id] = task
        return task

    async def run(self, user_query, project_id, file_ids=None):
        task = self.create(user_query, project_id, file_ids)
        return await task.drive(task.start)

    async def run_stream(self, user_query, project_id, file_ids=None):
        queue = asyncio.Queue()
        task = self.create(user_query, project_id, file_ids, queue)
        runner = asyncio.create_task(task.drive(task.start))
        try:
            while (event := await queue.get()) is not None:
                yield event
            await runner
        finally:
            if not runner.done():
                runner.cancel()
                await asyncio.gather(runner, return_exceptions=True)

    def get_result(self, task_id):
        return self.tasks[task_id].result()

    def get_evidence(self, project_id, task_id, result_id):
        """返回可信本地界面可展示的证据摘要，排除文档原文和文件清单。"""
        task = self.tasks[task_id]
        if task.request.project_id != project_id:
            raise Failure("Forbidden")
        name, value = task.evidence[result_id]
        if self.config.tools == "scientific":
            return {
                "tool_name": name,
                "result_id": result_id,
                "summary": {"source": "scientific-v1"},
            }
        if self.config.tools == "local-real":
            return {
                "tool_name": name,
                "result_id": result_id,
                "summary": {"source": "interview-v2"},
            }
        return {
            "tool_name": name,
            "result_id": result_id,
            "summary": value.model_dump(exclude={"excerpt", "file_ids"}),
        }

    def approve(self, task_id, payload_id):
        return self.guard.issue(self.tasks[task_id], payload_id)

    def reject(self, task_id):
        task = self.tasks[task_id]
        if task.status != "waiting_confirmation":
            raise Failure("InvalidState")
        self.guard.grants.pop(task_id, None)
        task.status = "rejected"
        task.emit("task", task.status, "用户已拒绝外发", permission_status="denied")
        return task.result()

    async def resume(self, task_id, approval_id):
        task = self.tasks[task_id]
        if task.status != "waiting_confirmation":
            raise Failure("InvalidState")
        task.status = "running"
        return await task.drive(lambda: task.submit(approval_id))

    async def cancel(self, task_id):
        task = self.tasks[task_id]
        if task.runner:
            task.runner.cancel()
            await asyncio.gather(task.runner, return_exceptions=True)
        elif task.status == "waiting_confirmation":
            self.guard.grants.pop(task_id, None)
            task.status = "cancelled"
            task.emit("task", task.status, "任务已取消")
        return task.result()
