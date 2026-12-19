from html import escape

from .tables import require

TITLES = {"scatter": "实测与预测", "residual": "残差图", "histogram": "误差分布"}
DEFINITION = "误差 e = 预测 − 实测。MAE 为 |e| 的均值，RMSE 为 e² 均值的平方根，Bias 为 e 均值。R² = 1 − Σe² / Σ(实测 − 实测均值)²，少于两对或实测恒定时不可计算。"
LIMIT = "只分析有效配对，缺失与无效行不参与计算。结果无法说明样本代表性或模型泛化能力。数值与图形仍可能泄密，请勿直接外发。"


def bounds(values):
    a, b = min(values), max(values)
    pad = (b - a) * 0.09 or abs(a) * 0.1 or 1
    return a - pad, b + pad


def charts(points, u, verdict=""):
    xs, ys = zip(*points)
    es = [y - x for x, y in points]

    def draw(kind):
        hist = kind == "histogram"
        scatter = kind == "scatter"
        xname = "误差 / Error" if hist else "实测 / Measured"
        yname = (
            "频数 / Count"
            if hist
            else ("预测 / Predicted" if scatter else "残差 / Residual") + f" ({u})"
        )
        a, b = bounds(es if hist else xs + ys if scatter else xs)
        if hist:
            bins = [0] * min(16, max(3, int(len(es) ** 0.5)))
            w = (b - a) / len(bins)
            for e in es:
                bins[min(len(bins) - 1, int((e - a) / w))] += 1
            c, d = 0, max(bins)
        else:
            c, d = (a, b) if scatter else bounds(es + [0])

        def X(v):
            return 112 + 576 * (v - a) / (b - a)

        def Y(v):
            return 342 - 276 * (v - c) / (d - c)

        svg = [
            '<svg xmlns="http://www.w3.org/2000/svg" width="760" height="420" viewBox="0 0 760 420" font-family="Microsoft YaHei, sans-serif" font-size="14" fill="#365263"><rect width="760" height="420" fill="white"/>'
        ]

        def label(x, y, t, anchor="middle"):
            svg.append(f'<text x="{x}" y="{y}" text-anchor="{anchor}">{escape(str(t))}</text>')

        label(32, 32, yname, "start")
        label(690, 32, f"{TITLES[kind]}    n = {len(points)}", "end")
        label(400, 406, xname + f" ({u})")
        label(705, 406, verdict, "end")
        for i in range(5):
            x = 112 + i * 144
            y = 342 - i * 69
            svg.append(f'<path d="M{x} 66V342 M112 {y}H688" stroke="#dfe8ea"/>')
            label(x, 368, f"{a + i * (b - a) / 4:.5g}")
            if not hist or i * d % 4 == 0:
                label(100, y + 5, f"{c + i * (d - c) / 4:.5g}", "end")
        svg.append('<path d="M112 66V342H688" fill="none" stroke="#587180"/>')
        if hist:
            for i, n in enumerate(bins):
                x = 112 + i * 576 / len(bins)
                svg.append(
                    f'<rect x="{x + 2}" y="{Y(n)}" width="{576 / len(bins) - 4}" height="{342 - Y(n)}" fill="#138479"/>'
                )
                if n:
                    label(x + 288 / len(bins), Y(n) - 5, n)
        else:
            path = "M112 342L688 66" if scatter else f"M112 {Y(0)}H688"
            svg.append(
                f'<path d="{path}" stroke="#cb672c" stroke-width="2" stroke-dasharray="7 5"/>'
            )
            label(346, 32, "y=x" if scatter else "e=0")
            for x, y in zip(xs, ys if scatter else es):
                svg.append(
                    f'<circle cx="{X(x):.3f}" cy="{Y(y):.3f}" r="5" fill="#077b76" opacity=".78"/>'
                )
        return "".join(svg) + "</svg>"

    return {k: draw(k) for k in TITLES}


def report(result):
    require(
        result.get("review") is False and result.get("export_allowed") is False,
        "尚未通过本机验证",
    )
    m = result["metrics"]
    stats = "".join(
        f"<td>{v:.8g}</td>" if v is not None else "<td>不可计算</td>"
        for v in (m[k] for k in ("n", "missing", "invalid", "mae", "rmse", "bias", "r2"))
    )
    return f"""<!doctype html><html lang="zh"><meta charset="utf-8"><title>配对误差分析</title>
    <style>body{{max-width:800px;margin:40px auto;font:16px/1.8 'Microsoft YaHei',sans-serif;color:#213b4d}}h2{{color:#006d63}}table{{text-align:center;width:100%;background:#eef7f5}}svg{{max-width:100%;height:auto}}section{{break-inside:avoid}}</style>
    <h1>配对误差分析</h1>ResearchVault · 本地复算 / {escape(result["engine"])} · 输入和输出同为 {escape(m["unit"])}，R² 无量纲
    <p>实测与预测各一列仅供本地计算。其余 {result["dropped"]} 列排除。原始标识及字段名隐藏，数据外发禁止。</p>
    <table><tr><th>有效</th><th>缺失</th><th>无效</th><th>MAE</th><th>RMSE</th><th>Bias</th><th>R²</th></tr><tr>{stats}</tr></table>
    <h2>{escape(result["claim"])}</h2>{escape(result["basis"])}<p>{DEFINITION}</p><p>{LIMIT}</p>
    {"".join("<section>" + s + "</section>" for s in result["charts"].values())}</html>"""
