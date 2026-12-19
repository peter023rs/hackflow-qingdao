import asyncio
import base64
import concurrent.futures
import json
import re
from pathlib import Path

import httpx
import pytest

from rv_visual import advice, cloud, extra
from rv_visual.analysis import analyze, fields
from rv_visual.bridge import host
from rv_visual.tables import Review, load


def paired(q, rows="10,15\n20,19\n30,32"):
    t = load(("实测,预测\n" + rows).encode(), "csv", None)
    return asyncio.run(analyze(t, "复算 MAE=" + q, "HV", [f["choice"] for f in fields(t)], "rules"))


@pytest.mark.parametrize(
    "claim,expected",
    [
        ("2.67", "按声明精度一致"),
        ("2.7", "按声明精度一致"),
        ("2.670", "不一致"),
        ("2.66", "不一致"),
    ],
)
def test_precision(claim, expected):
    r = paired(claim + " HV")
    assert r["claim"].endswith("，" + expected)
    assert r["claim_check"]["matches"] == (expected != "不一致")


@pytest.mark.parametrize(
    "input_text",
    [
        "2.67",
        "2.67 K",
        "2.67 HV 或 MAE=2.6 HV",
        "2e0 HV",
        "2,670 HV",
        "2.67 HV/m",
        "-2 HV",
        "NaN HV",
        "2.67 HV2",
    ],
)
def test_unknown_claim(input_text):
    r = paired(input_text)
    assert r["claim_check"] is None and "无法比较" in r["claim"]


def test_half_up():
    assert paired("1.01 HV", "0,1.005")["claim"].endswith("按声明精度一致")
    assert paired("2.00 HV", "0,2")["claim"].endswith("完全一致")
    assert paired("0 HV", "-1,-1")["claim"].endswith("完全一致")
    assert paired("0 HV", ",")["review"]


def aggregate(reverse=False):
    r = extra.calculate(extra.public_table(reverse), advice.PUBLIC_OPTIONS)
    r["focus"] = "groups"
    return {
        "result": r,
        "file_id": "test",
        "revision": "rev",
        "public": "reverse" if reverse else "batch",
    }


IDS = ["G1.mean", "G2.mean"]


class Capture(cloud.Adapter):
    def __init__(self):
        super().__init__()
        self.requests = []

    async def send(self, req):
        self.requests.append(req)
        return await super().send(req)


def test_task_sensitive_and_provenance():
    a = Capture()
    assert (
        json.loads(Path("rv_visual/advice.schema.json").read_bytes())
        == advice.Advice.model_json_schema()
    )
    for reverse, sign in [(False, " < "), (True, " > ")]:
        s = aggregate(reverse)
        g = advice.prepare(s, a, "data", IDS)
        r = asyncio.run(advice.send(s, a, g["ticket"], True))
        assert sign in r["summary"]
        assert "FAB" not in json.dumps(a.requests)
    s = aggregate()
    s["public"] = None
    with pytest.raises(Review):
        advice.prepare(s, a, "data", IDS)
    s = aggregate()
    with pytest.raises(Review):
        advice.prepare(s, a, "data", IDS[:1])
    s["result"]["groups"][0]["mean"] = 500
    with pytest.raises(Review):
        advice.prepare(s, a, "data", IDS)
    assert len(a.requests) == 2
    s["result"] = paired("2.67 HV")
    seen = []
    for key in ("residual", "histogram"):
        s["result"]["focus"] = key
        grant = advice.prepare(s, a, "plan", [])
        assert "evidence" not in json.loads(grant["request"]["body"]["messages"][1]["content"])
        seen.append(asyncio.run(advice.send(s, a, grant["ticket"], True))["chart"])
    assert seen == ["residual", "histogram"]


@pytest.mark.parametrize(
    "bad",
    [
        {"version": "3"},
        {"charts": ["groups", "https://bad"]},
        {"charts": ["groups"] * 5},
        {"steps": ["exec"]},
        {"unit": "HV"},
        {"value": 124},
        {"evidence": ["name"]},
        {"conclusions": [{"template": "first_higher", "evidence": IDS}]},
        {"conclusions": [{"template": "causes", "evidence": IDS}]},
        {"conclusions": []},
        {"conclusions": [{"template": "second_higher", "evidence": IDS[::-1]}]},
    ],
)
def test_bad_advice(bad):
    req = advice.prepare(aggregate(), Capture(), "data", IDS)["request"]
    data = json.loads(req["body"]["messages"][1]["content"])
    good = advice.simulate(data)
    with pytest.raises(ValueError):
        advice.verify(json.dumps({**json.loads(good), **bad}), data)
    for malformed in [good[:-2], good.replace("{", '{"task":"bad",', 1), "a" * 2100]:
        with pytest.raises(ValueError):
            advice.verify(malformed, data)
    data.pop("evidence")
    with pytest.raises(ValueError):
        advice.verify(good, data)


def test_http_race(caplog):
    marker = "PRIVATE_F3_7826"
    with (
        host() as (server, _bridge),
        httpx.Client(
            base_url=server.origin,
            trust_env=False,
            headers={"Origin": server.origin, "x-rv": "local"},
        ) as client,
    ):
        a = server.adapter = Capture()
        key = re.search('data-session="([^"]+)"', client.get("/").text)[1]
        client.headers["X-Session"] = key

        def post(action, **d):
            return client.post("/api/" + action, json=d)

        def grant():
            return post("advise", mode="data", approved=IDS)

        def send(k):
            return post("approve", ticket=k, approved=True).status_code

        data = extra.public_csv().decode("utf-8-sig").replace("FAB-0", marker)
        post("load", data=base64.b64encode(data.encode()).decode(), fmt="csv")
        assert post("statistics", **advice.PUBLIC_OPTIONS).status_code == 200
        assert grant().status_code == 400
        preview = post("advise", mode="plan", approved=[]).json()
        assert marker not in json.dumps(preview)
        post("batch")
        assert send(preview["ticket"]) == 400
        post("statistics", **advice.PUBLIC_OPTIONS)
        token = grant().json()["ticket"]
        post("cancel")
        assert send(token) == 400
        token = grant().json()["ticket"]
        a.model = "changed"
        assert send(token) == 400
        token = grant().json()["ticket"]
        state = server.sessions[key].state
        state["grant"] = (token, 0, *state["grant"][2:])
        assert send(token) == 400 and not a.requests
        token = grant().json()["ticket"]
        with concurrent.futures.ThreadPoolExecutor(2) as pool:
            assert sorted(pool.map(send, [token, token])) == [200, 400]
        assert len(a.requests) == 1
        assert marker not in json.dumps(a.requests) + caplog.text
        post("clear")
        assert key not in server.sessions and not state


@pytest.mark.parametrize("count", [1, 2, 3, 8, 9])
def test_groups(count):
    raw = "批次,实测\n" + "".join(
        f"PRIVATE_F3_{i},{v}\n" for i in range(count) for v in [-5, -3, -1]
    )
    t = load(raw.encode(), "csv", None)
    if count in (1, 9):
        with pytest.raises(Review):
            extra.calculate(t, advice.PUBLIC_OPTIONS)
        return
    r = extra.calculate(t, advice.PUBLIC_OPTIONS)
    assert r["groups"][0] == {"alias": "G1", "mean": -3, "n": 3, "sd": 2}
    assert r["charts"]["groups"].count("<circle") == count
    assert "PRIVATE_F3" not in extra.extra_report(r) + extra.configuration(r, "groups")


def test_distribution():
    t = load(("实测" + "长" * 80 + "\n" + "-3\n" * 5000).encode(), "csv", None)
    o = {
        "task": "describe",
        "question": "分布",
        "choices": ["measurement"],
        "unit": "HV",
        "exclude": False,
    }
    r = extra.calculate(t, o)
    assert r["metrics"]["median"] == -3 and r["metrics"]["sd"] == 0 and r["metrics"]["n"] == 5000
    assert "长" not in r["charts"]["distribution"]
    for text in ["实测(nm)\n1\n2\n3", "实测\n1", "实测\n1\n2", "姓名\n1\n2\n3", ""]:
        with pytest.raises(Review):
            extra.calculate(load(text.encode(), "csv", None), o)
