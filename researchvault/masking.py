"""Private processing. Only the preview string may cross the review boundary."""

import base64
import hashlib
import json
import os
import re
import secrets
from collections import Counter

from cryptography.fernet import Fernet, InvalidToken
from pydantic import BaseModel, ConfigDict, Field, model_validator

from .spark import Match

TOKEN = re.compile(r"\[RV_[A-Z]+_[A-F0-9]{10}_\d+\]")
# Conservative checks for edits to exposed measurements and clinical polarity.
NUMBERS = re.compile(r"\d+(?:\.\d+)?(?:\s?(?:mg|mmHg|bpm|kg|%|mL))?")
QUALIFIERS = re.compile(
    r"\b(?:no|not|never|without|negative|denies|denied|possible|suspected|resolved|"
    r"ruled out|mother|father|family|absent|positive|pending|confirmed)\b|"
    r"否认|无|未|疑似|已消失|父亲|母亲|排除|确诊",
    re.IGNORECASE,
)


class Review(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=False)
    note: str = Field(min_length=1, max_length=4000)
    matches: list[Match] = Field(min_length=1, max_length=100)
    revision: str = Field(
        default_factory=lambda: secrets.token_hex(5).upper(), pattern=r"^[A-F0-9]{10}$"
    )

    @model_validator(mode="after")
    def check(self):
        if "[rv_" in self.note.casefold():
            raise ValueError("Reserved token in input")
        seen = set()
        for m in self.matches:
            if not m.text.strip() or m.text not in self.note or m.text in seen or "\n" in m.text:
                raise ValueError("Invalid or duplicate span")
            seen.add(m.text)
        return self

    def prepare(self):
        mapping = {}
        spans = []
        for i, m in enumerate(self.matches, 1):
            token = f"[RV_{m.kind}_{self.revision}_{i}]"
            mapping[token] = m.text
            for hit in re.finditer(re.escape(m.text), self.note):
                spans.append((hit.start(), hit.end(), token))
        end = 0
        parts = []
        for a, b, token in sorted(spans):
            if a < end:
                raise ValueError("Resolve overlapping identifiers")
            parts.extend((self.note[end:a], token))
            end = b
        parts.append(self.note[end:])
        return "".join(parts), mapping

    def restore(self, edit):
        masked, mapping = self.prepare()

        def signature(text):
            return [
                (i, TOKEN.findall(line))
                for i, line in enumerate(text.splitlines())
                if TOKEN.search(line)
            ]

        if signature(masked) != signature(edit) or "[rv_" in TOKEN.sub("", edit).casefold():
            raise ValueError("Placeholder mismatch")

        def facts(text):
            plain = TOKEN.sub("", text)
            return NUMBERS.findall(plain), Counter(w.casefold() for w in QUALIFIERS.findall(plain))

        if facts(masked) != facts(edit):
            raise ValueError("Check changed measurements, negation, family or uncertainty")
        return TOKEN.sub(lambda hit: mapping[hit[0]], edit)


def _cipher(password, salt):
    if len(password) < 12 or len(password) > 256:
        raise ValueError("Use a passphrase of 12 to 256 characters")
    key = hashlib.scrypt(
        password.encode(), salt=salt, n=2**15, r=8, p=2, dklen=32, maxmem=64 * 1024 * 1024
    )
    return Fernet(base64.urlsafe_b64encode(key))


def seal(review, password):
    salt = os.urandom(16)
    return (salt + _cipher(password, salt).encrypt(review.model_dump_json().encode())).hex()


def unseal(blob, password):
    data = bytes.fromhex(blob)
    try:
        raw = _cipher(password, data[:16]).decrypt(data[16:])
        return Review.model_validate(json.loads(raw))
    except InvalidToken:
        raise ValueError("Invalid passphrase or file") from None
