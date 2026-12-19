"""Optional speech for generated venue replies. Keep the API key on the game server."""

import asyncio
import json
import os
import re
import secrets
import time
from dataclasses import dataclass, field

import httpx

TTL = 90
MAX_CLIPS = 32
MAX_BYTES = 1_000_000


@dataclass
class Clip:
    speaker: str
    voice: str
    language: str
    line: str
    expires: float
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)
    audio: bytes | None = None


# Accessed only on the game server's event loop. No files or conversation logs.
_clips: dict[str, Clip] = {}


def _voice(speaker: str, language: str) -> str | None:
    if os.getenv("RV_VENUE_LIVE_SPEECH") != "1" or not os.getenv("ELEVENLABS_API_KEY"):
        return None
    try:
        voices = json.loads(os.getenv("RV_VENUE_VOICES", "{}"))
    except (ValueError, RecursionError):
        return None
    voice = voices.get(speaker) if isinstance(voices, dict) else None
    if isinstance(voice, dict):
        voice = voice.get(language)
    if isinstance(voice, str) and re.fullmatch(r"[a-zA-Z0-9_-]{1,128}", voice):
        return voice
    return None


def issue(speaker: str, language: str, line: str) -> str | None:
    """Register a validated Spark reply without sending it to the speech service."""
    voice = _voice(speaker, language)
    if not voice:
        return None
    now = time.monotonic()
    for token, clip in list(_clips.items()):
        if clip.expires <= now:
            del _clips[token]
        elif (clip.speaker, clip.voice, clip.language, clip.line) == (
            speaker,
            voice,
            language,
            line,
        ):
            return token
    if len(_clips) >= MAX_CLIPS:
        del _clips[next(iter(_clips))]
    token = secrets.token_urlsafe(24)
    _clips[token] = Clip(speaker, voice, language, line, now + TTL)
    return token


async def _synthesize(clip: Clip) -> bytes:
    async with (
        asyncio.timeout(6),
        httpx.AsyncClient(trust_env=False, timeout=5) as client,
        client.stream(
            "POST",
            "https://api.elevenlabs.io/v1/text-to-speech/" + clip.voice,
            headers={"xi-api-key": os.environ["ELEVENLABS_API_KEY"], "Accept": "audio/mpeg"},
            params={"output_format": "mp3_44100_128"},
            json={
                "text": clip.line,
                "model_id": "eleven_flash_v2_5",
                "language_code": clip.language,
            },
        ) as response,
    ):
        if (
            response.status_code != 200
            or response.headers.get("content-type", "").split(";", 1)[0].strip().lower()
            != "audio/mpeg"
        ):
            return b""
        data = bytearray()
        async for chunk in response.aiter_bytes():
            if len(data) + len(chunk) > MAX_BYTES:
                return b""
            data.extend(chunk)
        return bytes(data)


async def playback(token: str) -> bytes | None:
    clip = _clips.get(token)
    if not clip or clip.expires <= time.monotonic():
        _clips.pop(token, None)
        return None
    async with clip.lock:
        if _voice(clip.speaker, clip.language) != clip.voice:
            return None
        if clip.audio is None:
            # Even cancelled or failed requests can consume credits. Never retry a token.
            clip.audio = b""
            try:
                clip.audio = await _synthesize(clip)
            except (httpx.HTTPError, OSError, ValueError):
                pass
        return clip.audio
