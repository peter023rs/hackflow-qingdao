from typing import Annotated, Literal
from uuid import uuid4

from pydantic import BaseModel, ConfigDict, Field, StringConstraints


def uid(prefix):
    return prefix + "_" + uuid4().hex


Ref = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{1,80}$")]


class Record(BaseModel):
    model_config = ConfigDict(
        extra="forbid", strict=True, frozen=True, revalidate_instances="always"
    )


class Config(Record):
    backend: Literal["mock", "spark", "rules"] = "mock"
    tools: Literal["mock", "local-real", "scientific"] = "mock"
    cloud: Literal["local-only", "mock-demo"] = "local-only"
    base_url: str = "http://127.0.0.1:8080/v1"
    model_name: str = "Spark-X2.6-4B"
    max_steps: int = Field(default=8, ge=1, le=64)
    retries: int = Field(default=1, ge=0, le=3)
    token_budget: int = Field(default=4096, ge=1024)
    model_timeout: float = Field(default=45, gt=0)


class Request(Record):
    project_id: Ref
    file_ids: list[Ref] = Field(max_length=16)
    user_query: str = Field(min_length=1, max_length=2000)


class Plan(Record):
    workflow: Literal["local", "cloud", "search"]
    anomalies: bool = False


class Call(Record):
    action: Literal["tool_call"]
    tool_name: Ref
    arguments: dict[str, str]
    purpose: str = Field(max_length=80)


class Finish(Record):
    action: Literal["finish"]
    result: str = Field(max_length=500)
    evidence_ids: list[Ref]


class Event(Record):
    task_id: str
    step_id: int
    tool_name: str
    execution_status: str
    execution_time: float = 0
    result_id: str | None = None
    error_type: str | None = None
    retry_count: int = 0
    permission_status: str = "internal"
    model_name: str
    message: str


class Theme(Record):
    label: str = Field(min_length=1, max_length=60)
    support: list[Ref] = Field(min_length=1)
    contrary: list[Ref]
    limitation: str = Field(min_length=1, max_length=160)


class CountedTheme(Theme):
    segment_count: int


class Keyword(Record):
    term: str
    occurrences: int
    segments: list[Ref]


class LocalResult(Record):
    version: Literal["local.v2"] = "local.v2"
    task_id: Ref
    masked_id: Ref | None = None
    backend: Literal["rules", "spark"]
    tool_source: Literal["interview-v2"] = "interview-v2"
    verified: bool = False
    review: list[str] = Field(default_factory=list)
    themes: list[CountedTheme] = Field(default_factory=list)
    keywords: list[Keyword] = Field(default_factory=list)
    evidence_ids: list[Ref] = Field(default_factory=list)
    export_allowed: Literal[False] = False


class Result(Record):
    task_id: str
    status: Literal[
        "running",
        "waiting_confirmation",
        "cancelled",
        "rejected",
        "failed",
        "completed",
        "needs_review",
    ]
    message: str
    payload_id: str | None = None
    preview: dict | None = None
    evidence_ids: list[str] = Field(default_factory=list)
    events: list[Event] = Field(default_factory=list)
    local: LocalResult | None = None


class Failure(Exception):
    pass
