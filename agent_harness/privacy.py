"""审批凭证只由受信任的宿主签发，不作为模型工具暴露。"""

from dataclasses import dataclass
from hashlib import sha256
from secrets import compare_digest, token_urlsafe

from .contracts import Failure, uid
from .mock_tools import Check, Masked, Payload


def validate(masked, check, payload):
    if not isinstance(masked, Masked) or not isinstance(check, Check) or not check.passed:
        raise Failure("PrivacyCheckFailed")
    if (
        not isinstance(payload, Payload)
        or masked.version != payload.version
        or masked.version != "synthetic_v1"
        or payload.count != 6
    ):
        raise Failure("UnsafePayload")


@dataclass(frozen=True)
class Pending:
    payload_id: str
    payload: Payload
    digest: bytes


class PrivacyGuard:
    def __init__(self):
        self.grants = {}

    @staticmethod
    def digest(task, payload_id, payload):
        fields = [
            task.id,
            task.request.project_id,
            task.file,
            payload_id,
            task.masked.model_dump_json(),
            payload.model_dump_json(),
        ]
        return sha256("\0".join(fields).encode()).digest()

    def prepare(self, task, payload):
        validate(task.masked, task.check, payload)
        key = uid("payload")
        return Pending(key, payload, self.digest(task, key, payload))

    def issue(self, task, payload_id):
        pending = task.pending
        if task.status != "waiting_confirmation" or pending.payload_id != payload_id:
            raise Failure("InvalidApproval")
        token = token_urlsafe(32)
        self.grants[task.id] = (token, pending.digest)
        return token

    def consume(self, task, token):
        grant = self.grants.pop(task.id, None)
        if (
            not grant
            or not isinstance(token, str)
            or not token.isascii()
            or not compare_digest(grant[0], token)
        ):
            raise Failure("InvalidApproval")
        return grant[1]

    def authorize(self, task, payload, digest):
        pending = task.pending
        if pending.payload != payload or self.digest(task, pending.payload_id, payload) != digest:
            raise Failure("ApprovalChanged")
        validate(task.masked, task.check, payload)
