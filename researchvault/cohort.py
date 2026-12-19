"""Compare a literal keyword count with reviewed, present-tense assertions."""

import json
import re
from typing import Annotated, get_args

from pydantic import BaseModel, ConfigDict, Field, TypeAdapter

from . import spark


class Observation(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)

    keyword: bool
    status: spark.Status


ROWS = TypeAdapter(Annotated[list[Observation], Field(min_length=2, max_length=30)])


def classify(note):
    return Observation(
        keyword=bool(re.search(r"\bcough(?:s|ed|ing)?\b|咳嗽", note, re.IGNORECASE)),
        status=spark.interpret(note, "cough (咳嗽)"),
    ).model_dump()


def summarize(values):
    rows = ROWS.validate_python(values)
    # Only counts over known classes can reach the prompt. Do not serialize notes or rows.
    groups = {
        status: sum(row.status == status for row in rows) for status in get_args(spark.Status)
    }
    return {
        "notes": len(rows),
        "keyword_hits": sum(row.keyword for row in rows),
        "keyword_hits_with_current_cough": sum(
            row.keyword and row.status == "present" for row in rows
        ),
        "reviewed_status": groups,
    }


def prompt(values):
    return (
        "Analyze a fictional note-labeling experiment. Each note is counted once. "
        "Compare literal cough keyword hits with reviewed current cough (present only). "
        "Report both fractions, the difference in percentage points, and how many keyword "
        "hits were not current. Identify one limitation and suggest one validation step. "
        "Use only these aggregate counts. Do not infer patient prevalence or give medical advice. "
        "Write under 120 words of plain text.\n\n" + json.dumps(summarize(values), indent=2)
    )
