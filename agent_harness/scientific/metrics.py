import math
from decimal import Decimal, localcontext

from ..contracts import Record
from .datasets import number
from .policy import role


class Metrics(Record):
    n: int
    missing: int
    invalid: int
    mae: float
    rmse: float
    bias: float
    unit: str


def columns(table):
    def one(r):
        keys = [h for h in table.headers if role(h) == r]
        if len(keys) != 1:
            raise ValueError("ColumnMismatch")
        return keys[0]

    return one("measurement"), one("prediction")


def pairs(table):
    x, y = columns(table)
    return [
        (
            row["__line__"],
            number(row[x], row["__line__"]),
            number(row[y], row["__line__"]),
        )
        for row in table.rows
    ]


def compute(rows, unit, bad):
    if unit not in {"logS", "kcal/mol", "nm", "HV", "W/(m·K)", "K"}:
        raise ValueError("UnknownUnit")
    factor = 4.184 if unit == "kcal/mol" else 1
    errors = [(y - x) * factor for _, x, y in rows if x is not None and y is not None]
    n = len(errors)
    if not n:
        raise ValueError("NoValidPairs")
    values = [
        math.fsum(map(abs, errors)) / n,
        math.sqrt(math.fsum(v * v for v in errors) / n),
        math.fsum(errors) / n,
    ]
    if not all(map(math.isfinite, values)):
        raise ValueError("NonFinite")
    return Metrics(
        n=n,
        missing=len(rows) - n,
        invalid=bad,
        mae=values[0],
        rmse=values[1],
        bias=values[2],
        unit="kJ/mol" if factor != 1 else unit,
    )


def audit(table):
    # 直接读取原始字符串，独立用十进制求和，避免复用脱敏表的统计实现。
    x, y = columns(table)
    with localcontext() as ctx:
        ctx.prec = 45
        ds = []
        for row in table.rows:
            if any(row[k].strip().casefold() in ("", "na", "n/a", "null", "?") for k in (x, y)):
                continue
            ds.append(Decimal(row[y]) - Decimal(row[x]))
        n = len(ds)
        if not n:
            raise ValueError("NoValidPairs")
        scale = Decimal("4.184") if table.unit == "kcal/mol" else Decimal(1)
        return Metrics(
            n=n,
            missing=len(table.rows) - n,
            invalid=table.bad,
            unit="kJ/mol" if table.unit == "kcal/mol" else table.unit,
            mae=float(sum(map(abs, ds)) * scale / n),
            rmse=float((sum(d * d for d in ds) / n).sqrt() * scale),
            bias=float(sum(ds) * scale / n),
        )


def identical(a, b):
    return all(
        math.isclose(getattr(a, k), getattr(b, k), abs_tol=1e-9, rel_tol=1e-9)
        for k in ("mae", "rmse", "bias")
    ) and (a.n, a.invalid, a.missing, a.unit) == (b.n, b.invalid, b.missing, b.unit)


def scatter(rows, unit):
    pts = [(x, y) for _, x, y in rows if x is not None and y is not None]
    lower = min(map(min, pts))
    upper = max(map(max, pts))

    def scale(v):
        return 65 + 390 * (v - lower) / (upper - lower or 1)

    svg = [
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 520 520">',
        '<rect width="520" height="520" fill="white"/>',
        '<path d="M65 65V455H455" fill="none" stroke="#355064"/><path d="M65 455L455 65" stroke="#de7944" stroke-dasharray="5 4"/>',
        f'<text x="65" y="32">Local only · n={len(pts)} · {unit}</text><text x="210" y="506">Experimental</text><text transform="translate(16 300) rotate(-90)">Calculated</text>',
    ]
    for i in range(5):
        v = lower + (upper - lower) * i / 4
        svg.append(
            f'<text x="{scale(v)}" y="477" text-anchor="middle">{v:.2f}</text><text x="59" y="{520 - scale(v)}" text-anchor="end">{v:.2f}</text>'
        )
    svg.extend(
        f'<circle cx="{scale(x):.2f}" cy="{520 - scale(y):.2f}" r="3" fill="#007775" opacity=".46"/>'
        for x, y in pts
    )
    return "".join(svg) + "</svg>"
