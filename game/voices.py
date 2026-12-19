"""Render fixed ARIA or LocalMind lines with an authorized ElevenLabs voice."""

import argparse
import json
import os
import re
from pathlib import Path

import httpx

SRC = Path(__file__).parent / "src"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("language", choices=["en", "zh"])
    parser.add_argument("voice_id", help="Voice ID licensed for this demo")
    team = json.loads((SRC / "venue/lines.json").read_text(encoding="utf-8"))
    parser.add_argument("--member", choices=team, help="Only render this team member's venue cue")
    parser.add_argument("--replace", action="store_true", help="Regenerate existing files")
    args = parser.parse_args()
    key = os.environ.get("ELEVENLABS_API_KEY")
    if not key or not re.fullmatch(r"[a-zA-Z0-9_-]+", args.voice_id):
        parser.error("Set ELEVENLABS_API_KEY and supply a valid voice ID.")
    if args.member:
        output = SRC / "venue/voices"
        lines = {args.member: team[args.member]}
    else:
        output = SRC / "voice"
        lines = json.loads((SRC / "dialogue.json").read_text(encoding="utf-8"))
    output.mkdir(exist_ok=True)
    url = "https://api.elevenlabs.io/v1/text-to-speech/" + args.voice_id
    with httpx.Client(headers={"xi-api-key": key}, timeout=60) as client:
        for name, script in lines.items():
            target = output / f"{args.language}-{name}.mp3"
            if args.member and any(target.with_suffix(ext).exists() for ext in (".m4a", ".wav")):
                parser.error(
                    f"A recording for {target.stem} already exists. Keep one take per cue."
                )
            if target.is_file() and not args.replace:
                continue
            response = client.post(
                url,
                json={"text": script[args.language], "model_id": "eleven_multilingual_v2"},
            )
            response.raise_for_status()
            if (
                not response.headers.get("content-type", "").startswith("audio/")
                or not response.content
            ):
                raise SystemExit("Expected speech audio. Check your ElevenLabs account.")
            target.write_bytes(response.content)
            print(f"Recorded {name}")


if __name__ == "__main__":
    main()
