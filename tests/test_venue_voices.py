"""Check the optional voice export without an account or any external traffic."""

import json
import sys

import httpx
import pytest

from game import voices


def test_member_voice_renders_one_line_and_preserves_existing_audio(monkeypatch, tmp_path):
    source = voices.SRC / "venue/lines.json"
    (tmp_path / "venue").mkdir()
    (tmp_path / "venue/lines.json").write_bytes(source.read_bytes())
    monkeypatch.setattr(voices, "SRC", tmp_path)
    monkeypatch.setenv("ELEVENLABS_API_KEY", "test-only")
    monkeypatch.setattr(sys, "argv", ["voices.py", "zh", "sample-id", "--member", "near"])
    calls = []

    def respond(request):
        calls.append(request)
        return httpx.Response(200, headers={"Content-Type": "audio/mpeg"}, content=b"audio")

    monkeypatch.setattr(httpx.HTTPTransport, "handle_request", lambda self, req: respond(req))
    voices.main()
    voices.main()
    output = tmp_path / "venue/voices"
    assert [file.name for file in output.iterdir()] == ["zh-near.mp3"]
    assert (output / "zh-near.mp3").read_bytes() == b"audio"
    assert len(calls) == 1
    assert calls[0].url.path == "/v1/text-to-speech/sample-id"
    assert json.loads(calls[0].content)["text"] == json.loads(source.read_text())["near"]["zh"]
    (output / "zh-near.m4a").write_bytes(b"phone")
    with pytest.raises(SystemExit):
        voices.main()
    assert len(calls) == 1
