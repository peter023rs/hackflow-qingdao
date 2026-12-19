"""Short, local-only turns for LocalMind and individual visitors in the rehearsal hall."""

import http.client
import json
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from . import spark

Member = Literal["aisle", "near", "window", "far"]
VENUE = Path(__file__).resolve().parents[1] / "game/src/venue"
TEAM = json.loads((VENUE / "teams.json").read_text(encoding="utf8"))
VISITORS = json.loads((VENUE / "visitors.json").read_text(encoding="utf8"))

TASKS = {
    "arrival": "Wave and welcome the player to the LocalMind table. No numbers.",
    "draft": "Read the draft's 30% figure aloud and ask for a check. Don't reveal the paper yet.",
    "challenge": "Point out the conflict with the paper's 13% figure.",
    "check": "Suggest how to check the evidence in ResearchVault.",
    "revise": "Say the corrected sentence with 13%, omitting the wrong value.",
    "limits": "Explain one study limitation without repeating the percentages.",
    "pitch": "Pitch how ResearchVault helps this team, without repeating the percentages.",
    "question": "Answer the player's latest question directly, in the language of the question.",
}


class Message(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    speaker: Literal["player"] | Member
    line: str = Field(min_length=1, max_length=180)


class Turn(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    recorded: bool = Field(False, exclude=True)
    table: Literal["LocalMind"] = "LocalMind"
    speaker: Member
    language: Literal["en", "zh"]
    event: Literal[
        "arrival", "draft", "challenge", "check", "revise", "limits", "pitch", "question"
    ]
    history: list[Message] = Field(max_length=8)


class Reply(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    gesture: Literal["wave", "nod", "point", "talk"]
    line: str = Field(min_length=1, max_length=140)


class Decision(Reply):
    next_speaker: Member


class VisitorMessage(Message):
    speaker: Literal["player", "visitor"]


class Encounter(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    recorded: bool = Field(False, exclude=True)
    visitor: str
    language: Literal["en", "zh"]
    event: Literal["arrival", "question"]
    history: list[VisitorMessage] = Field(max_length=8)


def respond(data, evidence):
    if "visitor" in data:
        encounter = Encounter.model_validate(data)
        person = VISITORS[encounter.visitor]
        if encounter.recorded and encounter.event == "arrival":
            return {"local": False, "recorded": True}
        if encounter.event == "question" and (
            not encounter.history or encounter.history[-1].speaker != "player"
        ):
            raise ValueError("Missing question")
        language = "English" if encounter.language == "en" else "Simplified Chinese"
        task = (
            "Answer the last message directly."
            if encounter.event == "question"
            else (
                "Say hello again and pick up the conversation."
                if encounter.history
                else "Greet them by your first name and mention a concrete detail about your interest."
            )
        )
        prompt = f"""You are {person["en"]} ({person["zh"]}), walking around HackFlows Qingdao. {person["bio"]}
Someone just said hi in the aisle. Chat casually as yourself. Mention the LocalMind table beside the central aisle only if asked.
{task} Reply in {language}, in at most 15 words or 30 Chinese characters. Stay in character and do not invent venue facts. Return JSON with gesture (wave, nod, point, talk) and line, without stage directions or speaker labels."""
        return generate(prompt, encounter, Reply)
    return team_turn(data, evidence)


def team_turn(data, evidence):
    turn = Turn.model_validate(data)
    if turn.recorded and turn.event != "question":
        return {"local": False, "recorded": True}
    if turn.event == "question" and (not turn.history or turn.history[-1].speaker != "player"):
        raise ValueError("Missing question")
    language = "English" if turn.language == "en" else "Simplified Chinese"
    team = TEAM
    roles = {key: f"{role['en']}. {role['goal']}" for key, role in team["roles"].items()}
    context = team["project"]
    task = TASKS[turn.event]
    context += "\nUnverified fictional draft: " + evidence["raw"]
    if turn.event not in ("arrival", "draft"):
        context += (
            "\nThe draft is WRONG (30%). Only Lin's published paper reports 13%. "
            "Cite Lin when giving the correct value. Lin 2025, page 1: "
            + evidence["evidence"][0]["text"]
        )
    prompt = f"""You play {turn.speaker} at the {turn.table} table at HackFlows Qingdao.
Team: {json.dumps(roles)}
{context}
Speak as your character in {language}. Use one brief natural sentence, under 18 words or 35 Chinese characters. No speaker labels. Never invent facts or claim you ran tools or changed the draft.
Your current task: {task} Build on the dialogue. Don't repeat lines. Keep project names unchanged.
Write the line in {language}. Return only JSON with gesture (wave, nod, point at the laptop, or talk), line and next_speaker (another teammate best placed to respond)."""
    return generate(prompt, turn, Decision)


def generate(prompt, turn, schema):
    try:
        decision = spark.ask(
            prompt, turn.model_dump_json(exclude_unset=True), schema, max_tokens=96, timeout=5
        )
    except (OSError, http.client.HTTPException, ValueError, KeyError, TypeError, IndexError):
        return {"local": False}
    if not decision.line.strip():
        return {"local": False}
    line = decision.line.strip().replace("\u2014", " - ")
    return {"local": True, **decision.model_dump(), "line": line}
