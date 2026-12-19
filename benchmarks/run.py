"""Run the fixed public-paper cases over the same stdio transport as AStudio."""

import argparse
import asyncio
import json
import sys
from datetime import UTC, datetime
from pathlib import Path
from time import monotonic

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

ROOT = Path(__file__).resolve().parents[1]


async def run(holdout=False):
    file = "holdout.json" if holdout else "claims.json"
    cases = json.loads(Path(__file__).with_name(file).read_text(encoding="utf-8"))
    server = StdioServerParameters(
        command=sys.executable,
        args=["-P", "-m", "researchvault.citations.public"],
        env={"PYTHONPATH": str(ROOT)},
    )
    results = []
    async with stdio_client(server) as (r, w), ClientSession(r, w) as client:
        await client.initialize()

        async def call(tool, **inputs):
            reply = await client.call_tool(tool, inputs)
            if reply.isError:
                raise RuntimeError(reply.content[0].text)
            return json.loads(reply.content[0].text)

        for case in cases:
            paper = case["paper"]
            start = monotonic()
            result = await call("verify_public_claim", filename=paper, claim=case["claim"])
            evidence = result["evidence"]
            for item in evidence:
                check = await call(
                    "confirm_public_quote", filename=paper, page=item["page"], quote=item["quote"]
                )
                item["matched"] = check["matched"]
            passed = score(case, result)
            results.append(
                {
                    **case,
                    "finding": result["finding"],
                    "supported": result["supported"],
                    "evidence": evidence,
                    "pass": passed,
                    "seconds": round(monotonic() - start, 2),
                }
            )
            print(
                len(results),
                paper,
                case["expected"],
                result["finding"],
                "PASS" if passed else "FAIL",
                flush=True,
            )

    report = {
        "completed_utc": datetime.now(UTC).isoformat(),
        "model": "Spark X2.6-4B",
        "transport": "local stdio MCP",
        "passed": sum(r["pass"] for r in results),
        "total": len(results),
        "false_supports": sum(r["supported"] and r["expected"] != "supports" for r in results),
        "quotes": sum(len(r["evidence"]) for r in results),
        "unmatched_quotes": sum(not e["matched"] for r in results for e in r["evidence"]),
        "results": results,
    }
    print({k: v for k, v in report.items() if k != "results"})
    output = ROOT / "output" / ("public-holdout.json" if holdout else "public-benchmark.json")
    output.parent.mkdir(exist_ok=True)
    output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    return report["passed"] == report["total"]


def score(case, result):
    expected = case["expected"]
    if result["supported"] != (expected == "supports"):
        return False
    evidence = result["evidence"]
    if any(not e["matched"] for e in evidence):
        return False
    if expected == "unresolved":
        return result["finding"] == "Unresolved reference"
    if expected == "insufficient":
        return not evidence and result["finding"] in (
            "Cited source insufficient",
            "Insufficient evidence",
        )
    return any(e["relation"] == expected and case["anchor"] in e["quote"] for e in evidence)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--holdout", action="store_true", help="Check the separate four-paper set.")
    sys.exit(0 if asyncio.run(run(parser.parse_args().holdout)) else 1)
