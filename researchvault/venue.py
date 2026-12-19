"""Short, local-only turns for LocalMind and individual visitors in the rehearsal hall."""

import http.client
import json
import re
from decimal import Decimal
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
    spoken: bool = Field(False, exclude=True)
    table: Literal["LocalMind"] = "LocalMind"
    speaker: Member
    language: Literal["en", "zh"]
    event: Literal[
        "arrival", "draft", "challenge", "check", "revise", "limits", "pitch", "question"
    ]
    history: list[Message] = Field(max_length=8)


class Reply(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    gesture: Literal["talk", "point", "nod", "wave"]
    line: str = Field(min_length=1, max_length=180)


class Decision(Reply):
    next_speaker: Member


class VisitorMessage(Message):
    speaker: Literal["player", "visitor"]


class Encounter(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    recorded: bool = Field(False, exclude=True)
    spoken: bool = Field(False, exclude=True)
    visitor: str
    language: Literal["en", "zh"]
    event: Literal["arrival", "question"]
    history: list[VisitorMessage] = Field(max_length=8)


def character(profile, language):
    voice = profile["style"]
    motto = profile["catchphrase"][language]
    reply_language = "English" if language == "en" else "Simplified Chinese"
    return f"""You are speaking face to face. Use your general knowledge to answer the latest question about any subject, including facts, jokes and casual chat.
Only when discussing your own work or identity use the project background above. Your style on that topic: {voice} A personal saying you may use once if relevant is "{motto}".
Use natural spoken {reply_language}. Answer concisely and specifically, in one or two sentences, under 155 characters. No markdown or stage directions. Never invent venue facts or claim private access."""


# Project facts are background, never a restriction on what someone can ask.
# Keep large role cards and manuscript evidence out of unrelated questions.
_PERSONAL = re.compile(
    r"\b(your|yours|yourself|project|prototype|demo|building|hackathon|hackflows|localmind|"
    r"researchvault|manuscript|draft|paper|claim|source|who are you|what do you|what are you|"
    r"what did you|tell me about it|how did you|how does it|working on|catchphrase)\b"
    r"|你们|你的|你是|你做|你在|项目|作品|原型|演示|黑客松|团队|草稿|论文|原文|口头禅|数据来源",
    re.IGNORECASE,
)


def open_topic(turn, question):
    if _PERSONAL.search(question):
        return False
    if isinstance(turn, Encounter):
        project = VISITORS[turn.visitor]["project"]
        if any(name.lower() in question.lower() for name in project.values()):
            return False
    # A short continuation can refer to a previous demonstration.
    if re.search(
        r"\b(it|that|this|them|next|more|hardest|why|again)\b|它|这个|那个|继续|然后|接下来|怎么改进",
        question,
        re.IGNORECASE,
    ):
        return not any(_PERSONAL.search(m.line) for m in turn.history[-3:-1])
    return True


def respond(data, evidence):
    if "visitor" in data:
        encounter = Encounter.model_validate(data)
        person = VISITORS[encounter.visitor]
        if encounter.recorded and encounter.event == "arrival" and not encounter.history:
            return {"local": False, "recorded": True}
        if encounter.event == "question" and (
            not encounter.history or encounter.history[-1].speaker != "player"
        ):
            raise ValueError("Missing question")
        task = (
            "Answer the latest question from the player."
            if encounter.event == "question"
            else (
                "You meet again. Pick up one detail from last time and offer a new angle."
                if encounter.history
                else "Introduce yourself and invite them to try one part of the demo."
            )
        )
        project = person["project"]
        prompt = f"""You are {person["en"]} ({person["zh"]}), a maker at HackFlows Qingdao. {person["bio"]}
Background for project questions only: {project["en"]} ({project["zh"]}). {person["demo"]}
LocalMind is beside the central aisle.
{character(person, encounter.language)}
{task} Return JSON with gesture and line (your actual spoken answer)."""
        return generate(prompt, encounter, Reply)
    return team_turn(data, evidence)


def team_turn(data, evidence):
    turn = Turn.model_validate(data)
    if turn.recorded and turn.event != "question":
        return {"local": False, "recorded": True}
    if turn.event == "question" and (not turn.history or turn.history[-1].speaker != "player"):
        raise ValueError("Missing question")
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
    profile = team["roles"][turn.speaker]
    prompt = f"""You are the {profile["en"]} at the {turn.table} table at HackFlows Qingdao.
Team roles: {json.dumps(roles)}
{context}
{character(profile, turn.language)}
When asked about our manuscript, stick to the supplied evidence. Never claim you ran tools or edited a document.
{task}
Return only JSON with gesture, line (the spoken answer) and next_speaker (another teammate best placed to respond)."""
    return generate(prompt, turn, Decision)


def calculation(question):
    """Check simple one-operation arithmetic independently of conversation history."""
    match = re.fullmatch(
        r"(?:what(?: is|['’]s)|calculate|solve|how much is|请问|计算)?\s*"
        r"([+-]?\d{1,10}(?:\.\d{1,6})?)\s*([+＋\-−×*xX÷/])\s*"
        r"([+-]?\d{1,10}(?:\.\d{1,6})?)\s*(?:等于多少|是多少|=)?[?？。!\s]*",
        question.strip(),
        re.IGNORECASE,
    )
    if not match:
        return None
    left, op, right = match.groups()
    a, b = Decimal(left), Decimal(right)
    if op in "/÷" and (not b or a % b):
        return None
    if op in "+＋":
        value = a + b
    elif op in "-−":
        value = a - b
    elif op in "*xX×":
        value = a * b
    else:
        value = a / b
    return format(value.normalize(), "f")


def generate(prompt, turn, schema):
    result = None
    if turn.event == "question":
        question = turn.history[-1].line
        result = calculation(question)
        language = "English" if turn.language == "en" else "Simplified Chinese"
        if result is not None or open_topic(turn, question):
            prompt = f"""You are a friendly, knowledgeable conversation partner. Answer the latest request directly in {language} using general knowledge. Use previous turns only if this is a follow-up. If they switch topics, follow the new subject. Never repeat earlier answers or add an unrelated pitch. Don't invent personal experiences.
Keep the spoken answer under 155 characters. Give a useful detail when helpful. Use talk for explanations, nod for agreement, point for directions, wave for greetings. Return JSON with gesture and line (the actual spoken answer)."""
            if isinstance(turn, Turn):
                prompt += " Also choose a next_speaker from aisle, near, window or far."
        # The current question is always last and outside the optional transcript.
        # This avoids completing an old pattern when the user switches topics.
        memory = [m.model_dump() for m in turn.history[:-1]]
        text = (
            "Prior conversation for reference only: "
            + json.dumps(memory, ensure_ascii=False)
            + "\n"
            if memory and result is None
            else ""
        )
        text += f"Answer this NEW message in {language}: {question}"
        if result is not None:
            prompt += f"\nVerified calculation result: {result}. Give it as the spoken answer."
    else:
        text = turn.model_dump_json(exclude_unset=True)
    try:
        decision = spark.ask(
            prompt,
            text,
            schema,
            max_tokens=160,
            timeout=10,
            temperature=0.55,
        )
    except (OSError, http.client.HTTPException, ValueError, KeyError, TypeError, IndexError):
        return {"local": False}
    line = decision.line.strip().replace("\u2014", " - ")
    if result is not None and line.strip(" .!。！") != result:
        line = result
    if not line:
        return {"local": False}
    if len(line) > 168 and line[-1] not in ".?!。！？":
        finish = max(line.rfind(c) for c in ".?!。！？")
        if finish > 8:
            line = line[: finish + 1]
    return {"local": True, **decision.model_dump(), "line": line}
