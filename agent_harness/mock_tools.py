"""仅使用合成夹具。每个任务拥有独立的工具实例和引用空间。"""

from typing import Literal

from .contracts import Failure, Record, Ref, uid
from .registry import Registry


class Files(Record):
    file_ids: list[Ref]


class Metadata(Record):
    file_id: Ref
    version: Ref


class Layout(Record):
    columns: int


class Risk(Record):
    sensitive_count: int


class Policy(Record):
    plan_id: Ref


class Masked(Record):
    masked_id: Ref
    version: Ref


class Check(Record):
    passed: bool


class Count(Record):
    anomalies: int


class Hits(Record):
    evidence_ids: list[Ref]


class Source(Record):
    evidence_id: Ref
    excerpt: str


class Stats(Record):
    mean: float


class Payload(Record):
    target: Literal["mock_analysis"]
    version: Ref
    metric: Literal["synthetic_count"]
    count: int


class Ticket(Record):
    payload_id: Ref


class Job(Record):
    job_id: Ref


class Saved(Record):
    report_id: Ref


def build_tools(
    project_id,
    files=("file_001", "file_002"),
    *,
    offline=False,
    empty=False,
    document="合成测量记录",
    valid=True,
):
    r = Registry()

    def tool(team, description, permission="local_read"):
        return r.tool(team=team, description=description, permission=permission)

    def require(condition):
        if not condition:
            raise Failure("InvalidReference")

    plan = uid("plan")
    masked = uid("masked")
    job = uid("job")
    mapping = {}

    @tool("Full Stack", "列出项目文件")
    def list_project_files(project_id: Ref) -> Files:
        require(project_id == scope)
        return Files(file_ids=list(files))

    scope = project_id

    @tool("Full Stack", "读取文件元数据")
    def get_file_metadata(file_id: Ref) -> Metadata:
        require(file_id in files)
        return Metadata(file_id=file_id, version="v1")

    @tool("ML", "读取数据结构")
    def inspect_dataset(file_id: Ref) -> Layout:
        require(file_id in files)
        return Layout(columns=4)

    @tool("ML", "识别敏感字段")
    def detect_sensitive_data(file_id: Ref) -> Risk:
        require(file_id in files)
        return Risk(sensitive_count=2)

    @tool("ML", "生成脱敏方案")
    def generate_masking_plan(file_id: Ref) -> Policy:
        require(file_id in files)
        return Policy(plan_id=plan)

    @tool("ML", "执行模拟脱敏", "local_write")
    def anonymize_dataset(file_id: Ref, plan_id: Ref) -> Masked:
        require(file_id in files and plan_id == plan)
        mapping[masked] = file_id
        return Masked(masked_id=masked, version="synthetic_v1")

    @tool("ML", "验证模拟脱敏结果")
    def validate_anonymization(masked_id: Ref) -> Check:
        return Check(passed=valid and masked_id in mapping)

    @tool("ML", "检测模拟异常")
    def detect_anomalies(masked_id: Ref) -> Count:
        require(masked_id in mapping)
        return Count(anomalies=1)

    @tool("RAG", "检索指定文件")
    async def search_documents(file_id: Ref, query: str) -> Hits:
        require(file_id in files)
        return Hits(evidence_ids=[] if empty else ["ev_001"])

    @tool("RAG", "获取证据片段")
    def retrieve_evidence(evidence_id: Ref) -> Source:
        require(evidence_id == "ev_001")
        return Source(evidence_id=evidence_id, excerpt=document)

    @tool("RAG", "获取文档版本")
    def get_document_metadata(file_id: Ref) -> Metadata:
        return get_file_metadata(file_id)

    @tool("ML", "计算证据样本均值")
    def calculate_statistics(evidence_id: Ref) -> Stats:
        require(evidence_id == "ev_001")
        return Stats(mean=3.5)

    @tool("ML", "核验模拟均值")
    def verify_results(mean: float) -> Check:
        return Check(passed=mean == 3.5)

    @tool("ML", "本地还原映射", "local_write")
    def restore_mapping(masked_id: Ref, mean: float) -> Stats:
        require(masked_id in mapping)
        return Stats(mean=mean)

    @tool("Full Stack", "模拟保存结果", "local_write")
    def save_result(result_id: Ref) -> Saved:
        return Saved(report_id=uid("report"))

    @tool("Full Stack", "创建确认请求", "approval")
    def request_user_confirmation(payload_id: Ref) -> Ticket:
        return Ticket(payload_id=payload_id)

    @tool("Cloud", "本地生成合成外发预览")
    def preview_cloud_payload(masked_id: Ref) -> Payload:
        require(masked_id in mapping)
        return Payload(
            target="mock_analysis",
            version="synthetic_v1",
            metric="synthetic_count",
            count=6,
        )

    @tool("Cloud", "提交合成统计量", "cloud_mock")
    async def submit_cloud_analysis(payload: Payload) -> Job:
        if offline:
            raise ConnectionError
        return Job(job_id=job)

    @tool("Cloud", "获取模拟云端结果", "cloud_mock")
    async def get_cloud_result(job_id: Ref) -> Stats:
        require(job_id == job)
        return Stats(mean=3.5)

    return r
