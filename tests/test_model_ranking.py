"""Behavioral tests for choosing a stand-in for a retired model."""

from __future__ import annotations

import pytest

from model_dispatcher.providers.model_ranking import is_chat_model, rank_replacements

_OPENAI = ["gpt-5.1", "gpt-6-luna", "gpt-6.1-terra", "gpt-6.2-sol", "gpt-6-astra"]


@pytest.mark.parametrize(
    ("wanted", "available", "known_good", "expected"),
    [
        # Same line and size, newest version, undated name first.
        (
            "claude-haiku-4-5-20251001",
            ["claude-sonnet-5-6", "claude-haiku-5", "claude-haiku-5-5"],
            (),
            ["claude-haiku-5-5", "claude-haiku-5", "claude-sonnet-5-6"],
        ),
        (
            "gpt-6-luna",
            ["gpt-7-luna-2027-05-01", "gpt-7-luna"],
            (),
            ["gpt-7-luna", "gpt-7-luna-2027-05-01"],
        ),
        # A cheap model gets a cheap stand-in first, and never the premium one.
        (
            "gpt-4o-mini",
            _OPENAI,
            (),
            ["gpt-6-luna", "gpt-5.1", "gpt-6.2-sol", "gpt-6.1-terra"],
        ),
        ("claude-haiku-4-5", ["claude-opus-5-6"], (), []),
        # A premium model may be replaced by a premium one.
        (
            "claude-opus-4-8",
            ["claude-sonnet-5-6", "claude-opus-5-6"],
            (),
            ["claude-opus-5-6", "claude-sonnet-5-6"],
        ),
        # A free variant is never replaced by a paid one.
        (
            "deepseek/deepseek-chat-v3:free",
            ["deepseek/deepseek-chat-v4", "deepseek/deepseek-r2:free"],
            (),
            ["deepseek/deepseek-r2:free"],
        ),
        # With the whole line gone, only known-good models qualify.
        (
            "llama-3.1-8b-instant",
            ["qwen/qwen3-32b", "openai/gpt-oss-120b", "openai/gpt-oss-20b"],
            ("openai/gpt-oss-20b", "openai/gpt-oss-120b"),
            ["openai/gpt-oss-20b", "openai/gpt-oss-120b"],
        ),
        # Models that can't chat, and the retired one itself, are left out.
        (
            "gemini-2.0-flash",
            ["gemini-2.0-flash", "gemini-3-flash-image", "gemini-4-flash-preview"],
            (),
            [],
        ),
        ("gpt-4o", [], (), []),
    ],
)
def test_rank_replacements(
    wanted: str, available: list[str], known_good: tuple[str, ...], expected: list[str]
) -> None:
    assert rank_replacements(wanted, available, known_good) == expected


@pytest.mark.parametrize(
    ("model", "expected"),
    [("gpt-6-luna", True), ("gpt-6-realtime", False), ("text-embedding-4", False)],
)
def test_is_chat_model(model: str, expected: bool) -> None:
    assert is_chat_model(model) is expected
