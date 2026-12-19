"""Short-lived audio for Spark replies. Only the game server holds provider credentials."""

import asyncio
import json
import os
import re
import secrets
import sys
import time
from collections.abc import AsyncIterator
from contextlib import aclosing
from dataclasses import dataclass, field
from pathlib import Path

import httpx

from . import venue_tts

DEVICE_VOICES = Path(__file__).resolve().parents[1] / "game/models/elevenlabs.json"

TTL = 90
MAX_CLIPS = 32
MAX_BYTES = 1_000_000


@dataclass
class Clip:
    speaker: str
    voice: str | None
    fallback: bool
    language: str
    line: str
    expires: float
    attempted: bool = False
    provider: str = "local"
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)
    audio: bytes | None = None


# Accessed only on the game server's event loop. No files or conversation logs.
_clips: dict[str, Clip] = {}


def _key() -> str | None:
    mode = os.getenv("RV_VENUE_LIVE_SPEECH")
    if mode == "1":
        return os.getenv("ELEVENLABS_API_KEY")
    if mode is not None or sys.platform != "darwin" or not DEVICE_VOICES.is_file():
        return None
    # Presence of the device-only voice map opts this Mac into the named
    # Keychain item. Do not use an ambient API key from another application.
    try:
        from keyring.backends.macOS import Keyring
        from keyring.errors import KeyringError
    except ImportError:
        return None
    try:
        return Keyring().get_password("HackFlows Qingdao", "ElevenLabs NPC speech")
    except (KeyringError, OSError):
        return None


def _voice(speaker: str, language: str) -> str | None:
    mode = os.getenv("RV_VENUE_LIVE_SPEECH")
    if mode not in (None, "1"):
        return None
    try:
        if mode is None:
            if sys.platform != "darwin" or not DEVICE_VOICES.is_file():
                return None
            voices = json.loads(DEVICE_VOICES.read_text(encoding="utf8"))
        else:
            if not os.getenv("ELEVENLABS_API_KEY"):
                return None
            voices = json.loads(os.getenv("RV_VENUE_VOICES", "{}"))
    except (OSError, ValueError, RecursionError):
        return None
    voice = voices.get(speaker) if isinstance(voices, dict) else None
    if isinstance(voice, dict):
        voice = voice.get(language)
    if isinstance(voice, str) and re.fullmatch(r"[a-zA-Z0-9_-]{1,128}", voice):
        return voice
    return None


def issue(speaker: str, language: str, line: str, *, local_audio: bool = False) -> str | None:
    """Register a validated Spark reply without sending it to the speech service."""
    if not local_audio and os.getenv("RV_VENUE_LIVE_SPEECH") != "1":
        return None
    voice = _voice(speaker, language)
    fallback = local_audio and venue_tts.available()
    if not voice and not fallback:
        return None
    now = time.monotonic()
    for token, clip in list(_clips.items()):
        if clip.expires <= now:
            del _clips[token]
        elif (clip.speaker, clip.voice, clip.fallback, clip.language, clip.line) == (
            speaker,
            voice,
            fallback,
            language,
            line,
        ):
            return token
    if len(_clips) >= MAX_CLIPS:
        del _clips[next(iter(_clips))]
    token = secrets.token_urlsafe(24)
    _clips[token] = Clip(speaker, voice, fallback, language, line, now + TTL)
    return token


async def _elevenlabs(clip: Clip) -> AsyncIterator[bytes]:
    key = await asyncio.to_thread(_key)
    if not key or not clip.voice:
        return
    async with (
        httpx.AsyncClient(trust_env=False, timeout=8) as client,
        client.stream(
            "POST",
            f"https://api.elevenlabs.io/v1/text-to-speech/{clip.voice}/stream",
            headers={"xi-api-key": key, "Accept": "audio/mpeg"},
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
            return
        async for chunk in response.aiter_bytes():
            if chunk:
                yield chunk


async def _audio(clip: Clip) -> AsyncIterator[bytes]:
    # Concurrent browser reads share a single generation. If a listener leaves,
    # closing this generator also closes the outstanding provider HTTP request.
    async with clip.lock:
        if clip.audio is not None:
            if clip.audio:
                yield clip.audio
            return
        chunks = bytearray()
        if clip.voice and not clip.attempted:
            # Even an incomplete response may consume credits.
            clip.attempted = True
            try:
                async with aclosing(_elevenlabs(clip)) as upstream:
                    async for part in upstream:
                        if len(chunks) + len(part) > MAX_BYTES:
                            return
                        clip.provider = "elevenlabs"
                        chunks.extend(part)
                        yield part
            except (httpx.HTTPError, OSError, ValueError):
                if chunks:
                    return  # Never repeat a partially spoken line in a second voice.
        if not chunks and clip.fallback:
            clip.provider = "local"
            try:
                stream = iter(venue_tts.synthesize(clip.speaker, clip.language, clip.line))
                while True:
                    part = await asyncio.to_thread(next, stream, None)
                    if part is None:
                        break
                    if len(chunks) + len(part) > MAX_BYTES:
                        return
                    if part:
                        chunks.extend(part)
                        yield part
            except (ImportError, OSError, ValueError, RuntimeError, KeyError):
                return
        clip.audio = bytes(chunks)


async def playback(token: str) -> bytes | AsyncIterator[bytes] | None:
    clip = _clips.get(token)
    if not clip or clip.expires <= time.monotonic():
        _clips.pop(token, None)
        return None
    if _voice(clip.speaker, clip.language) != clip.voice:
        return None
    if clip.audio is not None:
        return clip.audio
    # Wait for just the first block so we can still send 502 for an empty take.
    source = _audio(clip)
    first = await anext(source, None)
    if first is None:
        return b""

    async def stream():
        async with aclosing(source):
            yield first
            async for block in source:
                yield block

    return stream()


def provider(token: str) -> str:
    clip = _clips.get(token)
    return clip.provider if clip else "unknown"
