"""Exercise the actual game routes with mocked local and remote inference."""

import asyncio
import json

import httpx
import pytest
from starlette.testclient import TestClient

from researchvault import game, venue
from researchvault import venue_speech as speech

QUESTION = {
    "speaker": "near",
    "event": "question",
    "language": "zh",
    "history": [{"speaker": "player", "line": "我在本地输入的问题"}],
}
PATH = "/mission/venue"
CLIPS = PATH + "-speech/"


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("ELEVENLABS_API_KEY", "test-only")
    monkeypatch.setenv("RV_VENUE_LIVE_SPEECH", "1")
    monkeypatch.setenv(
        "RV_VENUE_VOICES", '{"near":{"zh":"voice-cn","en":"voice-en"},"mei":"mei01"}'
    )
    monkeypatch.setattr(speech, "_clips", {})

    def reply(prompt, context, schema, **kwargs):
        assert '"recorded"' not in context and '"spoken"' not in context
        data = {"gesture": "talk", "line": "本地回复"}
        if schema == venue.Decision:
            data["next_speaker"] = "aisle"
        return schema(**data)

    async def deny(self, request):
        pytest.fail("Unexpected external request")

    monkeypatch.setattr(venue.spark, "ask", reply)
    monkeypatch.setattr(httpx.AsyncHTTPTransport, "handle_async_request", deny)
    with TestClient(
        game.app, base_url=game.ORIGIN, headers={"x-rv": "local", "origin": game.ORIGIN}
    ) as c:
        yield c


@pytest.mark.parametrize(
    "setting",
    [
        {"RV_VENUE_LIVE_SPEECH": "0"},
        {"ELEVENLABS_API_KEY": ""},
        {"RV_VENUE_VOICES": "{}"},
        {"RV_VENUE_VOICES": '{"near":"invalid/path"}'},
        {"RV_VENUE_VOICES": '{"near":{"en":"only-english"}}'},
        {"RV_VENUE_VOICES": "oops"},
    ],
)
def test_opt_in_and_valid_configuration_required(client, monkeypatch, setting):
    for key, val in setting.items():
        monkeypatch.setenv(key, val)
    result = client.post(PATH, json=QUESTION)
    assert result.json()["local"]
    assert "speech" not in result.json()
    assert not speech._clips


def test_recorded_lines_require_no_inference_and_questions_still_work(client, monkeypatch):
    with monkeypatch.context() as m:
        m.setattr(venue.spark, "ask", lambda *a, **kw: pytest.fail("Unexpected inference"))
        for changes in [{"visitor": "mei"}, {"speaker": "near", "event": "draft"}]:
            turn = {
                "event": "arrival",
                "history": [],
                "language": "en",
                "recorded": True,
                **changes,
            }
            assert client.post(PATH, json=turn).json() == {"local": False, "recorded": True}
            assert client.post(PATH, json={**turn, "recorded": "true"}).status_code == 400
        assert not speech._clips
    assert client.post(PATH, json={**QUESTION, "recorded": True}).json()["speech"]


def test_reply_is_synthesized_only_on_local_playback(client, monkeypatch):
    turn = client.post(PATH, json=QUESTION)
    response = turn.json()
    assert "test-only" not in turn.text and "voice-cn" not in turn.text
    token = response["speech"]
    url = CLIPS + token
    assert client.get(CLIPS + "not-a-token").status_code == 404
    assert client.get(url + "?text=other").status_code == 400
    assert client.head(url).status_code == 400
    assert client.get(url, headers={"origin": "null"}).status_code == 403
    assert client.get(url, headers={"sec-fetch-site": "cross-site"}).status_code == 403
    sent = []

    async def record(self, request):
        sent.append(request)
        return httpx.Response(200, content=b"ID3-audio", headers={"Content-Type": "audio/mpeg"})

    monkeypatch.setattr(httpx.AsyncHTTPTransport, "handle_async_request", record)
    for _ in range(2):
        audio = client.get(url)
        assert audio.content == b"ID3-audio"
        assert audio.headers["content-type"] == "audio/mpeg"
        assert audio.headers["cache-control"] == "no-store"
    assert client.post(PATH, json=QUESTION).json()["speech"] == token
    assert len(sent) == 1
    assert sent[0].headers["xi-api-key"] == "test-only"
    assert str(sent[0].url) == (
        "https://api.elevenlabs.io/v1/text-to-speech/voice-cn/stream?output_format=mp3_44100_128"
    )
    assert json.loads(sent[0].content) == {
        "language_code": "zh",
        "model_id": "eleven_flash_v2_5",
        "text": response["line"],
    }
    visitor = client.post(
        PATH, json={"visitor": "mei", "event": "arrival", "language": "en", "history": []}
    ).json()
    assert visitor["speech"] != token
    assert client.get(CLIPS + visitor["speech"]).status_code == 200
    assert sent[-1].url.path.endswith("/mei01/stream")
    assert json.loads(sent[-1].content)["language_code"] == "en"
    monkeypatch.delenv("RV_VENUE_LIVE_SPEECH")
    assert client.get(url).status_code == 404


@pytest.mark.parametrize("failure", ["http", "timeout", "not-mp3", "empty", "too-long"])
def test_no_billing_retry_or_provider_error_leak(client, monkeypatch, failure):
    calls = []

    async def fail(self, request):
        calls.append(request)
        if failure == "timeout":
            raise httpx.ReadTimeout("private error")
        return httpx.Response(
            429 if failure == "http" else 200,
            content=b"" if failure == "empty" else b"private error",
            headers={"content-type": "audio/wav" if failure == "not-mp3" else "audio/mpeg"},
        )

    if failure == "too-long":
        monkeypatch.setattr(speech, "MAX_BYTES", 3)
    monkeypatch.setattr(httpx.AsyncHTTPTransport, "handle_async_request", fail)
    url = CLIPS + client.post(PATH, json=QUESTION).json()["speech"]
    for _ in range(2):
        audio = client.get(url)
        assert audio.status_code == 502 and not audio.content
    assert len(calls) == 1


def test_tokens_are_bounded_and_expire(client, monkeypatch):
    monkeypatch.setattr(speech, "MAX_CLIPS", 1)
    expired = speech.issue("mei", "en", "One.")
    monkeypatch.setattr(speech, "TTL", 0)
    recent = speech.issue("mei", "en", "Two.")
    assert len(speech._clips) == 1
    assert client.get(CLIPS + expired).status_code == 404
    assert client.get(CLIPS + recent).status_code == 404
    assert not speech._clips


def test_cancelled_playback_cannot_trigger_a_second_request(client, monkeypatch):
    calls = []

    async def cancel(clip):
        calls.append(clip)
        if clip:
            raise asyncio.CancelledError
        yield b""

    monkeypatch.setattr(speech, "_elevenlabs", cancel)
    token = speech.issue("near", "zh", "你好！")
    with pytest.raises(asyncio.CancelledError):
        asyncio.run(speech.playback(token))
    assert asyncio.run(speech.playback(token)) == b""
    assert len(calls) == 1


def test_stream_yields_before_completion_and_cancellation_closes_upstream(client, monkeypatch):
    events = []

    class Audio(httpx.AsyncByteStream):
        async def __aiter__(self):
            events.append("first")
            yield b"first-frame"
            events.append("second")
            yield b"second-frame"

        async def aclose(self):
            events.append("closed")

    async def response(self, request):
        assert request.url.path.endswith("/stream")
        return httpx.Response(200, stream=Audio(), headers={"Content-Type": "audio/mpeg"})

    monkeypatch.setattr(httpx.AsyncHTTPTransport, "handle_async_request", response)

    async def play():
        token = speech.issue("near", "zh", "第一句话。第二句话。")
        reader = await speech.playback(token)
        assert speech.provider(token) == "elevenlabs"
        assert await anext(reader) == b"first-frame"
        assert events == ["first"]
        await reader.aclose()
        assert events == ["first", "closed"]
        assert await speech.playback(token) == b""
        assert events == ["first", "closed"]

    asyncio.run(play())


def test_muting_does_not_issue_a_token_and_local_voice_handles_missing_key(client, monkeypatch):
    assert "speech" not in client.post(PATH, json={**QUESTION, "spoken": False}).json()
    monkeypatch.setenv("RV_VENUE_LIVE_SPEECH", "0")
    monkeypatch.setattr(speech.venue_tts, "available", lambda: True)
    generated = []

    def synthesize(speaker, language, line):
        generated.append((speaker, language, line))
        yield b"speech-"
        yield b"data"

    monkeypatch.setattr(speech.venue_tts, "synthesize", synthesize)
    turn = client.post(PATH, json={**QUESTION, "spoken": True}).json()
    assert not generated
    for _ in range(2):
        take = client.get(CLIPS + turn["speech"])
        assert take.headers["X-Venue-Voice"] == "local"
        assert take.content == b"speech-data"
    assert generated == [("near", "zh", "本地回复")]


def test_cloud_failure_before_first_frame_can_use_local_audio(client, monkeypatch):
    calls = []

    async def fail(self, request):
        calls.append(request)
        return httpx.Response(429, content=b"provider not available")

    monkeypatch.setattr(httpx.AsyncHTTPTransport, "handle_async_request", fail)
    monkeypatch.setattr(speech.venue_tts, "available", lambda: True)
    monkeypatch.setattr(speech.venue_tts, "synthesize", lambda *args: iter([b"offline-audio"]))
    token = client.post(PATH, json={**QUESTION, "spoken": True}).json()["speech"]
    assert client.get(CLIPS + token).content == b"offline-audio"
    assert client.get(CLIPS + token).content == b"offline-audio"
    assert len(calls) == 1


def test_partial_stream_never_restarts_the_same_line_in_another_voice(client, monkeypatch):
    async def interrupted(clip):
        yield b"intro"
        raise httpx.ReadTimeout("interrupted")

    monkeypatch.setattr(speech, "_elevenlabs", interrupted)
    monkeypatch.setattr(speech.venue_tts, "available", lambda: True)
    monkeypatch.setattr(speech.venue_tts, "synthesize", lambda *a: pytest.fail("Repeated line"))
    token = client.post(PATH, json={**QUESTION, "spoken": True}).json()["speech"]
    assert client.get(CLIPS + token).content == b"intro"


@pytest.mark.parametrize(
    "text,language,expected",
    [
        ("1+1=2", "en", "one plus one equals two"),
        ("1+1=2", "zh", "一加一等于二"),
        ("14", "en", "fourteen"),
        ("14", "zh", "十四"),
        ("13%", "zh", "百分之十三"),
        ("-1.5", "en", "negative one point five"),
    ],
)
def test_lexicon_hears_numbers_and_operators(text, language, expected):
    assert speech.venue_tts.spoken_text(text, language) == expected
