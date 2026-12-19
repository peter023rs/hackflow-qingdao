import asyncio
import inspect
import time
from collections.abc import Callable
from dataclasses import dataclass
from typing import Literal, get_type_hints

from pydantic import ValidationError, create_model

from .contracts import Failure, Record, uid

Permission = Literal["local_read", "local_write", "approval", "cloud_mock"]


class Spec(Record):
    name: str
    description: str
    team: str
    permission: Permission
    version: str = "1.0"
    inputs: type[Record]
    outputs: type[Record]
    handler: Callable
    timeout: float = 5

    def schema(self):
        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": self.description,
                "parameters": self.inputs.model_json_schema(),
            },
        }


class Registry:
    def __init__(self):
        self.tools = {}

    def tool(self, *, description, permission, team, name=None, version="1.0", timeout=5):
        def register(fn):
            key = name or fn.__name__
            if key in self.tools:
                raise ValueError("工具重名")
            types = get_type_hints(fn, include_extras=True)
            inputs = create_model(
                key + "_input",
                __base__=Record,
                **{k: (types[k], ...) for k in inspect.signature(fn).parameters},
            )
            self.tools[key] = Spec(
                name=key,
                description=description,
                team=team,
                permission=permission,
                version=version,
                inputs=inputs,
                outputs=types["return"],
                handler=fn,
                timeout=timeout,
            )
            return fn

        return register

    def catalog(self):
        return [
            dict(
                s.schema()["function"],
                output=s.outputs.model_json_schema(),
                permission=s.permission,
                version=s.version,
                team=s.team,
                timeout=s.timeout,
            )
            for s in self.tools.values()
        ]


@dataclass
class Execution:
    status: str
    elapsed: float
    permission: str
    retries: int = 0
    value: Record | None = None
    result_id: str | None = None


class Executor:
    def __init__(self, registry, retries=1):
        self.registry = registry
        self.retries = retries

    async def execute(self, name, args, allowed, permissions):
        start = time.perf_counter()
        count = 0
        permission = "denied"

        def end(status, value=None):
            return Execution(
                status,
                round((time.perf_counter() - start) * 1000, 3),
                permission,
                count,
                value,
                uid("result") if value is not None else None,
            )

        spec = self.registry.tools.get(name)
        if not spec:
            return end("UnknownTool")
        if name not in allowed or spec.permission not in permissions:
            return end("Forbidden")
        permission = "allowed"
        try:
            params = spec.inputs.model_validate(args)
        except ValidationError:
            return end("InvalidInput")
        while True:
            try:
                async with asyncio.timeout(spec.timeout):
                    fn = spec.handler
                    kwargs = {k: getattr(params, k) for k in type(params).model_fields}
                    value = (
                        await fn(**kwargs)
                        if inspect.iscoroutinefunction(fn)
                        else await asyncio.to_thread(fn, **kwargs)
                    )
                try:
                    return end("ok", spec.outputs.model_validate(value))
                except ValidationError:
                    return end("InvalidOutput")
            except TimeoutError:
                return end("Timeout")
            except ConnectionError:
                if spec.permission != "local_read" or count >= self.retries:
                    return end("Unavailable")
                count += 1
                await asyncio.sleep(0.02 * count)
            except Failure:
                return end("RejectedInput")
            except Exception:  # noqa: BLE001 隔离第三方工具异常
                return end("ToolError")
