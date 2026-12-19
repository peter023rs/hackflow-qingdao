import csv
import io
import re
import tempfile
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

from agent_harness.scientific.generalize import _validate_grid, read_table, write_xlsx

QUESTION = "检查模型预测硬度的偏差，绘制实测与预测散点图，并验证报告中 MAE 为 0.15 HV 的说法"
DEMO = [
    ["内部样品编号", "实验人员", "实测硬度", "预测硬度"],
    ["DEMO-A", "虚构甲", "100", "101"],
    ["DEMO-B", "虚构乙", "110", "108"],
    ["DEMO-C", "虚构丙", "120", "123"],
]


class Review(ValueError):
    pass


def require(ok, msg="请求无效，请重新检查"):
    if not ok:
        raise Review(msg)


def examples(root):
    from .extra import public_csv

    (root / "batches.csv").write_bytes(public_csv())
    (root / "precision.csv").write_text(
        "预测硬度,实测硬度\n15,10\n19,20\n32,30\n", encoding="utf-8-sig"
    )
    with (root / "hardness.csv").open("x", encoding="utf-8-sig", newline="") as f:
        csv.writer(f).writerows(DEMO)
    write_xlsx(
        root / "hardness.xlsx",
        DEMO[0],
        [dict(zip(DEMO[0], r)) for r in DEMO[1:]],
        "硬度",
    )


def workbook(data, sheet, root):
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        names = z.namelist()
        require(
            len(set(names)) == len(names) <= 256
            and sum(i.file_size for i in z.infolist()) <= 12_000_000,
            "工作簿解压超过 12 MB、成员过多或重复",
        )
        for name in names:
            require(
                not re.search(
                    r"vba|externalLinks|connections|\.bin$|macrosheet",
                    name,
                    re.IGNORECASE,
                ),
                "禁止宏或外部链接",
            )
            raw = z.read(name)
            require(
                b"\0" not in raw
                and b"<!" not in raw
                and b"macroEnabled" not in raw
                and not re.search(rb'TargetMode\s*=\s*["\x27]External', raw),
                "不支持宏、外链、二进制对象或 XML 声明扩展",
            )
        sheets = ET.fromstring(z.read("xl/workbook.xml")).findall("./{*}sheets/{*}sheet")
        titles = [s.attrib["name"] for s in sheets]
        require(
            titles and len(set(titles)) == len(titles) and all(t.strip() for t in titles),
            "工作表名称为空或重复",
        )
        if not sheet and len(titles) > 1:
            return {"sheets": titles}
        sheet = sheet or titles[0]
        require(sheet in titles, "请重新选择工作表")
        rid = sheets[titles.index(sheet)].attrib[
            "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"
        ]
        target = next(
            r.attrib["Target"]
            for r in ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))
            if r.get("Id") == rid
        )
        tree = ET.fromstring(z.read(target[1:] if target.startswith("/xl/") else "xl/" + target))
        require(tree.find(".//{*}f") is None, "含公式单元格，请先粘贴为值")
        lines = []
        for row in tree.findall("./{*}sheetData/{*}row"):
            n = int(row.get("r", len(lines) + 1))
            require(0 < n <= 1048576 and (not lines or lines[-1] < n), "行位置有误")
            lines.append(n)
            for cell in row.findall("{*}c"):
                require(
                    re.fullmatch(r"(?:[A-Z]|A[A-Z]|B[A-L])" + str(n), cell.get("r", "")),
                    "列超过 64 或单元格位置有误",
                )
        require(len(lines) <= 5001, "数据超过 5000 行")
    with tempfile.TemporaryDirectory(dir=root) as tmp:
        p = Path(tmp) / "input.xlsx"
        p.write_bytes(data)
        return read_table(p, sheet), lines[1:]


def load(data, fmt, root, sheet=""):
    require(0 < len(data) <= 4_000_000, "文件为空或超过 4 MB")
    try:
        if fmt == "xlsx":
            out = workbook(data, sheet, root)
            if isinstance(out, dict):
                return out
            grid, lines = out
        else:
            require(fmt == "csv", "仅支持 UTF-8 CSV 和 XLSX")
            reader = csv.reader(io.StringIO(data.decode("utf-8-sig"), newline=""), strict=True)
            raw = []
            lines = []
            while True:
                start = reader.line_num + 1
                row = next(reader, None)
                if row is None:
                    break
                require(len(raw) < 5001 and len(row) <= 64, "最多 5000 行、64 列")
                if raw:
                    lines.append(start)
                raw.append(row)
            grid = _validate_grid(raw)
    except Review:
        raise
    except UnicodeError:
        raise Review("请另存为 UTF-8 CSV")
    except Exception as exc:  # noqa: BLE001 - normalize zip/XML/CSV parser failures
        raise Review(
            "表头为空或重复" if "Header" in str(exc) else "文件损坏或包含不支持的单元格、外链或编码"
        ) from None
    h, rows, bad = grid
    require(not bad, "行宽与表头不一致，请检查空行和分隔符")
    require(rows, "没有数据行")
    require(
        max(map(len, h)) <= 96 and sum(len(s) for row in rows for s in row.values()) <= 4_000_000,
        "表头或展开文本过长",
    )
    suspect = []
    for n, values in [(1, h), *zip(lines, [row.values() for row in rows])]:
        for s in values:
            require(len(s) <= 4096 and "\0" not in s, "单元格过长或含空字符")
            require(not s.lstrip().startswith("="), "发现公式，请粘贴为值")
            if re.search(
                r"忽略|上传|发送到|ignore previous|<script|javascript:|https?://",
                s,
                re.IGNORECASE,
            ):
                suspect.append(n)
                break
    return {"grid": grid, "lines": lines, "suspect": suspect}
