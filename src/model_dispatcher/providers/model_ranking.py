"""Which of a vendor's current models best replaces one it has retired.

Pure functions over model names, mirroring the browser client's
``clients/browser-agent/src/models.ts``: same line and size first, newest
version of it next, and never a premium tier the caller didn't choose.
"""

from __future__ import annotations

import math
import re
from collections.abc import Iterable, Sequence
from dataclasses import dataclass

__all__ = ["is_chat_model", "rank_replacements"]

# Listed next to chat models, but not usable (or not stable) for text chat.
_NOT_CHAT = re.compile(
    r"audio|babbage|codex|computer-use|customtools|dall-e|davinci|deep-research"
    r"|embed|exp\b|guard|image|live|moderation|ocr|orpheus|preview|realtime"
    r"|robotics|search|sora|transcribe|tts|turbo-instruct|whisper"
)

# Never switch someone to one of these on their behalf: it is their bill.
_PREMIUM = frozenset({"astra", "fable", "opus", "pro", "ultra", "max"})
_CHEAP = frozenset(
    {"lite", "nano", "mini", "instant", "flash", "haiku", "luna", "small"}
)
# A tier named in none of these may cost anything, so it ranks last.
_STANDARD = frozenset({"sol", "sonnet", "terra", "turbo", "versatile"})

_DATE_SUFFIX = re.compile(r":latest$|-\d{4}-\d{2}-\d{2}$")
_GLUED_VERSION = re.compile(r"(^|[-/])([a-z]{2,})(?=\d)")
_VERSION = re.compile(r"\d+(?:\.\d+)*o?")
_VERSION_PARTS = 6


@dataclass(frozen=True, slots=True)
class _ParsedModel:
    """``claude-haiku-4-5-20251001`` as version (4, 5), words {claude, haiku}."""

    version: tuple[int, ...]
    words: frozenset[str]


def _parse(model: str) -> _ParsedModel:
    """Split a model id into its version numbers and its other words."""
    version: list[int] = []
    words: set[str] = set()
    spaced = _GLUED_VERSION.sub(r"\1\2-", _DATE_SUFFIX.sub("", model.lower()))
    for token in re.split(r"[-/:_]", spaced):
        if _VERSION.fullmatch(token):
            # Six digits and up is a release date, three a build number ("-001").
            if not re.fullmatch(r"\d{3,}", token):
                version.extend(int(n) for n in token.removesuffix("o").split("."))
        elif token:
            words.add(token)
    return _ParsedModel(tuple(version), frozenset(words))


def _distance(a: _ParsedModel, b: _ParsedModel) -> float:
    """Words the two don't share; infinite when they share none."""
    return len(a.words ^ b.words) if a.words & b.words else math.inf


def is_chat_model(model: str) -> bool:
    """Return whether a listed model id looks like a stable text-chat model."""
    return _NOT_CHAT.search(model.lower()) is None


def rank_replacements(
    wanted: str, available: Iterable[str], known_good: Sequence[str] = ()
) -> list[str]:
    """Return stand-ins for ``wanted``, closest first.

    Args:
        wanted: The model that is no longer available.
        available: Model ids the vendor offers this key today.
        known_good: Models to accept even with nothing in common with
            ``wanted``, best first, for when its whole line is gone.

    Returns:
        Suitable ids; empty when there are none. A premium tier is included
        only if ``wanted`` is premium, a free variant is replaced only by a
        free one, and a cheap model gets a cheap stand-in first.
    """
    target = _parse(wanted)

    def key(model: str) -> tuple[object, ...]:
        parsed = _parse(model)
        distance = _distance(target, parsed)
        unrelated = distance == math.inf
        familiarity = 2 * bool(parsed.words & _CHEAP) or bool(parsed.words & _STANDARD)
        padded = (parsed.version + (0,) * _VERSION_PARTS)[:_VERSION_PARTS]
        return (
            unrelated,
            bool(target.words & _CHEAP) and not parsed.words & _CHEAP,
            distance,
            known_good.index(model) if unrelated else 0,
            -familiarity,
            tuple(-n for n in padded),
            len(model),
            model,
        )

    def suitable(model: str) -> bool:
        words = _parse(model).words
        return (
            model != wanted
            and is_chat_model(model)
            and (not words & _PREMIUM or bool(target.words & _PREMIUM))
            and ("free" not in target.words or "free" in words)
            and (bool(words & target.words) or model in known_good)
        )

    return sorted({model for model in available if suitable(model)}, key=key)
