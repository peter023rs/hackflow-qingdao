"""数据仿真：真实蒙特卡洛抽样与统计量计算（纯标准库，本机执行）。"""
import math
import random
import statistics


def run(samples=10000, seed=20261219, bins=12):
    random.seed(seed)
    data = [random.gauss(0.0, 1.0) for _ in range(samples)]
    mean = statistics.fmean(data)
    std = statistics.stdev(data)
    # 偏度 / 峰度（正态分布理论值 0 / 3）
    skew = sum((x - mean) ** 3 for x in data) / (samples * std ** 3)
    kurt = sum((x - mean) ** 4 for x in data) / (samples * std ** 4)
    # 直方图
    lo, hi = -4.0, 4.0
    width = (hi - lo) / bins
    counts = [0] * bins
    for x in data:
        i = int((x - lo) / width)
        if 0 <= i < bins:
            counts[i] += 1
    hist = [{"x0": round(lo + i * width, 3), "x1": round(lo + (i + 1) * width, 3),
             "count": counts[i]} for i in range(bins)]
    # 拟合曲线（正态密度）
    fit = [{"x": round(lo + i * width + width / 2, 3),
            "y": round(samples * width / (std * math.sqrt(2 * math.pi)) *
                        math.exp(-((lo + i * width + width / 2 - mean) / std) ** 2 / 2), 2)}
           for i in range(bins)]
    return {"samples": samples, "seed": seed,
            "mean": round(mean, 4), "std": round(std, 4),
            "skew": round(skew, 4), "kurt": round(kurt, 4),
            "hist": hist, "fit": fit}
