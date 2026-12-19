"""On-device voices for unscripted dialogue. No player text is accepted here."""

import os
import re
import threading
from functools import lru_cache
from importlib.util import find_spec
from pathlib import Path

from .venue import TEAM, VISITORS

ROOT = Path(__file__).resolve().parents[1] / "game" / "models" / "kokoro"
MODEL = Path(os.getenv("RV_VENUE_TTS_DIR", ROOT))
FILES = {
    "model.int8.onnx": "05d793700b0b507f760c183c0e39bdd6a97b43d32fdc7bf7b54a5179f1b11222",
    "voices.bin": "e64a5a581d8c2a350d848f51c3121657cd83aa07ed6109172177345874a7244c",
    "lexicon-us-en.txt": "448e122195ecff75fb55099764c83424f43ce8bdef2f6eab050c9bada9f7743d",
    "lexicon-zh.txt": "fea060803db3e59193987f1a3436f56917bda09f3b3595b6588e46ae60cebf93",
    "tokens.txt": "931ab2df2400cd65d580a22402024c2347ced8ae9ea300e545144b1aacc48e14",
}
_PROFILES = {**VISITORS, **TEAM["roles"]}
_lock = threading.Lock()


def available():
    return all((MODEL / name).is_file() for name in FILES) and all(
        find_spec(pkg) is not None for pkg in ("sherpa_onnx", "espeakng_loader", "lameenc", "numpy")
    )


@lru_cache(maxsize=1)
def _engine():
    import espeakng_loader
    import sherpa_onnx as so

    vocabulary = Path(__file__).with_name("venue_words.txt")
    kokoro = so.OfflineTtsKokoroModelConfig(
        model=str(MODEL / "model.int8.onnx"),
        voices=str(MODEL / "voices.bin"),
        tokens=str(MODEL / "tokens.txt"),
        data_dir=espeakng_loader.get_data_path(),
        lexicon=f"{MODEL / 'lexicon-us-en.txt'},{MODEL / 'lexicon-zh.txt'},{vocabulary}",
    )
    config = so.OfflineTtsModelConfig(kokoro=kokoro, num_threads=4)
    return so.OfflineTts(so.OfflineTtsConfig(model=config))


# This Kokoro lexicon recognises words, but drops raw numerals and operators.
# Only the speech copy is expanded. Captions and dialogue history stay verbatim.
_EN = [
    "zero",
    "one",
    "two",
    "three",
    "four",
    "five",
    "six",
    "seven",
    "eight",
    "nine",
    "ten",
    "eleven",
    "twelve",
    "thirteen",
    "fourteen",
    "fifteen",
    "sixteen",
    "seventeen",
    "eighteen",
    "nineteen",
]
_TENS = [
    "zero",
    "ten",
    "twenty",
    "thirty",
    "forty",
    "fifty",
    "sixty",
    "seventy",
    "eighty",
    "ninety",
]
_ZH = "零一二三四五六七八九"


def _integer(n: int, zh: bool) -> str:
    if zh:
        if n < 10:
            return _ZH[n]
        for scale, unit in (
            (100000000, "亿"),
            (10000, "万"),
            (1000, "千"),
            (100, "百"),
            (10, "十"),
        ):
            if n >= scale:
                head, tail = divmod(n, scale)
                first = "" if 10 <= n < 20 else _integer(head, True)
                gap = "零" if 0 < tail < scale // 10 else ""
                return first + unit + gap + (_integer(tail, True) if tail else "")
    if n < 20:
        return _EN[n]
    if n < 100:
        return _TENS[n // 10] + (" " + _EN[n % 10] if n % 10 else "")
    for scale, unit in (
        (10**9, "billion"),
        (10**6, "million"),
        (1000, "thousand"),
        (100, "hundred"),
    ):
        if n >= scale:
            head, tail = divmod(n, scale)
            return (
                _integer(head, False) + " " + unit + (" " + _integer(tail, False) if tail else "")
            )
    raise ValueError("Invalid numeral")


def spoken_text(line: str, language: str) -> str:
    zh = language == "zh"
    digits = _ZH if zh else _EN
    gap = "" if zh else " "

    def number(match):
        whole, fraction, pct = match.groups()
        if len(whole) > 12 or (len(whole) > 1 and whole.startswith("0")):
            value = gap.join(digits[int(i)] for i in whole)
        else:
            value = _integer(int(whole), zh)
        if fraction:
            value += ("点" if zh else " point ") + gap.join(digits[int(i)] for i in fraction)
        if pct:
            value = "百分之" + value if zh else value + " percent"
        return gap + value + gap

    text = line.replace("ResearchVault", "Research Vault").replace("LocalMind", "Local Mind")
    text = re.sub(r"(?<=\d),(?=\d{3}\b)", "", text)
    text = re.sub(r"(?<=\d)\s*[xX]\s*(?=\d)", "×", text)
    text = re.sub(r"(?<=\d)\s*[-−]\s*(?=\d)", "减" if zh else " minus ", text)
    text = re.sub(r"[-−](?=\d)", "负" if zh else "negative ", text)
    for marks, en, cn in (
        ("+＋", "plus", "加"),
        ("=＝", "equals", "等于"),
        ("×*", "times", "乘以"),
        ("÷/", "divided by", "除以"),
    ):
        for mark in marks:
            text = text.replace(mark, cn if zh else f" {en} ")
    text = re.sub(r"(\d+)(?:\.(\d+))?([%％]?)", number, text)
    text = text.replace("’", "'").replace("“", '"').replace("”", '"')
    return re.sub(r"\s+([.,!?])", r"\1", " ".join(text.split()))


def phrases(text, language):
    """Start the first clause early. Prefer punctuation over mid-phrase cuts."""
    # The second chunk can synthesize while the first plays. Leave short lines intact.
    limit = 14 if language == "zh" else 43
    while len(text) > limit * 1.4:
        stops = list(re.finditer(r"[，。！？；、]|[,.!?;:]\s+", text[: limit + 10]))
        cuts = [match.end() for match in stops if match.end() >= limit * 0.4]
        if cuts:
            cut = min(cuts, key=lambda n: abs(n - limit * 0.77))
        elif language == "en":
            links = list(
                re.finditer(
                    r" (?=and |or |but |that |where |with |so |then |because |while )",
                    text[: limit + 10],
                    re.IGNORECASE,
                )
            )
            cut = next((m.end() for m in links if m.end() >= limit * 0.5), 0)
        else:
            cut = next(
                (n for n in range(9, min(len(text), 20)) if text[n] in "再也就然用把让和还"), 0
            )
        if not cut or len(text) - cut < limit * 0.42:
            break
        yield text[:cut].strip()
        text = text[cut:].strip()
        limit = 21 if language == "zh" else 66
    if text:
        yield text


def synthesize(speaker: str, language: str, line: str):
    """Encode a server-approved line for the existing browser and Unreal MP3 players."""
    import lameenc
    import numpy as np

    voice = _PROFILES[speaker]["voice"][language]
    text = spoken_text(line, language)
    encoder = lameenc.Encoder()
    encoder.set_bit_rate(112)
    encoder.set_in_sample_rate(24000)
    encoder.set_channels(1)
    encoder.set_quality(2)
    for phrase in phrases(text, language):
        with _lock:
            take = _engine().generate(phrase, sid=voice, speed=1.075)
        samples = np.asarray(take.samples, dtype=np.float32)
        if not samples.size or not np.isfinite(samples).all():
            continue
        peak = np.max(np.abs(samples))
        if peak < 0.0001:
            continue
        pcm = (samples * (28500 / peak)).astype("<i2")
        yield bytes(encoder.encode(pcm.tobytes()))
    yield bytes(encoder.flush())


if __name__ == "__main__":
    from .launcher import download

    MODEL.mkdir(parents=True, exist_ok=True)
    for name, checksum in FILES.items():
        source = "csukuangfj/kokoro-int8-multi-lang-v1_1/resolve/main/" + name
        download(
            ["https://huggingface.co/" + source, "https://hf-mirror.com/" + source],
            MODEL / name,
            checksum,
        )
    print(f"Verified Kokoro NPC voices in {MODEL}")
