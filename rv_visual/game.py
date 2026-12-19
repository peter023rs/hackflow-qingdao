"""Protocol v1. No browser cookies or workbench objects enter this layer."""

import asyncio
import secrets
import threading
import time
from pathlib import Path
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, TypeAdapter, model_validator

from .analysis import analyze, fields, model_for, observed
from .tables import DEMO, QUESTION, Review, load


class Strict(BaseModel):
    model_config = ConfigDict(
        extra="forbid", strict=True, allow_inf_nan=False, validate_assignment=True
    )


Id = Annotated[str, Field(pattern=r"^[A-Za-z0-9_-]{32}$")]


class Run(Strict):
    case_id: Literal["hardness-v1"]
    replay: bool


class Status(Strict):
    run_id: Id


class Confirm(Status):
    decision: Literal["accept_correction"]


REQUEST = {"run": Run, "status": Status, "confirm": Confirm}


class Metrics(Strict):
    n: int
    missing: int
    invalid: int
    mae: float
    rmse: float
    bias: float
    r2: float | None
    unit: Literal["HV"]


class Claim(Strict):
    claimed: float
    actual: float
    unit: Literal["HV"]
    matches: bool


class Point(Strict):
    measured: float
    predicted: float


class Chart(Strict):
    kind: Literal["scatter"]
    unit: Literal["HV"]
    points: list[Point] = Field(min_length=1, max_length=3)


class Result(Strict):
    fields: list[Literal["drop", "local_measurement", "local_prediction"]] = Field(max_length=4)
    metrics: Metrics
    claim_check: Claim
    chart_spec: Chart


class Reply(Status):
    version: Literal["1"] = "1"
    mode: Literal["rules", "mock", "replay", "8080", "18088"]
    status: Literal["running", "needs_review", "failed", "awaiting_confirmation", "completed"]
    completed: bool = False
    result: Result | None = None
    error: Literal["timeout", "unavailable", "review", "expired", "busy"] | None = None
    queue_ms: int = 0
    inference_ms: int = 0

    @model_validator(mode="after")
    def consistent(self):
        if (
            self.completed != (self.status == "completed")
            or self.completed
            and self.mode not in ("8080", "18088")
        ):
            raise ValueError("Invalid completion")
        if (self.result is not None) != (self.status in ("completed", "awaiting_confirmation")):
            raise ValueError("Invalid payload")
        return self


def schema():
    return TypeAdapter(Run | Status | Confirm | Reply).json_schema()


async def demo(engine, factory=model_for):
    t = load(("\n".join(",".join(r) for r in DEMO)).encode(), "csv", None)
    choices = [f["choice"] for f in fields(t)]
    r = await analyze(t, QUESTION, "HV", choices, engine, factory=factory)
    if r["review"]:
        raise Review()
    m = r["metrics"]
    names = t["grid"][0]
    points = [
        Point(
            measured=float(row[names[choices.index("measurement")]]),
            predicted=float(row[names[choices.index("prediction")]]),
        )
        for row in t["grid"][1]
    ]
    if not r["claim_check"]:
        raise Review()
    return Result(
        fields=["local_" + v if v else "drop" for v in choices],
        metrics=m,
        claim_check=Claim(**r["claim_check"]),
        chart_spec=Chart(kind="scatter", unit=m["unit"], points=points),
    ), r["timing"]


class Refused(Exception):
    def __init__(self, code):
        self.code = code


class Jobs:
    ttl = 300
    timeout = 110

    def __init__(self, engine, factory=model_for):
        self.engine = engine
        self.factory = factory
        self.lock = threading.Lock()
        self.jobs = {}
        self.active = 0
        self.root = None

    def sweep(self):
        with self.lock:
            self.jobs = {k: v for k, v in self.jobs.items() if v[1] > time.monotonic()}

    async def work(self, mode):
        if mode == "replay":
            return Result.model_validate_json(
                Path(__file__).with_name("replay.json").read_bytes()
            ), {}
        return await observed(self.root, "game", mode, demo(mode, self.factory))

    def worker(self, key, mode):
        async def task():
            async with asyncio.timeout(self.timeout):
                return await self.work(mode)

        started = time.monotonic()
        try:
            data, timing = asyncio.run(task())
            if time.monotonic() - started >= self.timeout:
                raise TimeoutError
            patch = dict(status="awaiting_confirmation", result=data, **timing)
        except Review as exc:
            patch = (
                {"status": "needs_review", "error": "review"}
                if not any(t in str(exc) for t in ["未运行", "繁忙", "探测"])
                else {"status": "failed", "error": "unavailable"}
            )
        except Exception as exc:  # noqa: BLE001 - every worker must enter a terminal state
            patch = {
                "status": "failed",
                "error": "timeout"
                if isinstance(exc, TimeoutError) or str(exc) == "timeout"
                else "unavailable",
            }
        with self.lock:
            self.active -= 1
            if key in self.jobs:
                entry = self.jobs[key]
                entry[2] = Reply(**{**entry[2].model_dump(), **patch})

    def call(self, owner, action, data):
        request = REQUEST[action].model_validate(data)
        self.sweep()
        with self.lock:
            now = time.monotonic()
            if action == "run":
                if self.active >= 3 or len(self.jobs) >= 64:
                    raise Refused(503)
                key = secrets.token_urlsafe(24)
                r = Reply(
                    run_id=key,
                    mode="replay" if request.replay else self.engine,
                    status="running",
                )
                self.jobs[key] = [owner, now + self.ttl, r, 0]
                self.active += 1
                threading.Thread(target=self.worker, args=(key, r.mode), daemon=True).start()
                return r.model_dump()
            entry = self.jobs.get(request.run_id)
            if not entry or owner != entry[0] or now >= entry[1]:
                raise Refused(403)
            r = entry[2]
            if action == "confirm":
                if (
                    r.status != "awaiting_confirmation"
                    or r.mode not in ("8080", "18088")
                    or self.factory is not model_for
                    or not r.result
                    or r.result.claim_check.matches
                ):
                    raise Refused(403)
                r = entry[2] = Reply(**{**r.model_dump(), "status": "completed", "completed": True})
            else:
                if now - entry[3] < 0.15:
                    raise Refused(503)
                entry[3] = now
            return r.model_dump()
