"""Behavioral tests for carrying on after a vendor retires a model."""

from __future__ import annotations

import logging
from collections.abc import Callable
from types import SimpleNamespace

import pytest

from model_dispatcher import (
    CompletionRequest,
    CompletionResponse,
    ErrorClass,
    Message,
    ModelDispatcherError,
    ModelGateway,
    ModelTier,
    ProviderCapability,
    Role,
    TenantContext,
    TenantId,
    Usage,
)
from model_dispatcher.providers import (
    AnthropicProvider,
    GeminiProvider,
    GroqProvider,
    MockProvider,
    OpenAIProvider,
)
from model_dispatcher.providers.model_recovery import (
    RecoveringProvider,
    ReplacementMemory,
)

_REQUEST = CompletionRequest(
    messages=(Message(role=Role.USER, content="hi"),), tenant=TenantId("t")
)


class _VendorError(Exception):
    def __init__(self, error_class: ErrorClass) -> None:
        super().__init__(f"model {error_class.value}")
        self.error_class = error_class


class _FakeVendor(RecoveringProvider):
    """A vendor whose models answer, or fail with a given error class."""

    def __init__(
        self,
        models: dict[str, ErrorClass | None],
        *,
        listing_fails: bool = False,
        model: str = "acme-1-mini",
    ) -> None:
        self.name = f"acme:{model}"
        self.tier = ModelTier.FREE
        self.capabilities = ProviderCapability.NONE
        self._model = model
        self._api_key = None
        self._models = models
        self._listing_fails = listing_fails
        self._memory = ReplacementMemory()  # type: ignore[misc]
        self.calls: list[str] = []

    def _send(
        self, request: CompletionRequest, api_key: str | None
    ) -> CompletionResponse:
        self.calls.append(self._model)
        failure = self._models.get(self._model, ErrorClass.UNAVAILABLE)
        if failure is not None:
            raise _VendorError(failure)
        return CompletionResponse(
            message=Message(role=Role.ASSISTANT, content=self._model),
            usage=Usage(),
            provider_name=self.name,
            tier=self.tier,
        )

    async def _asend(
        self, request: CompletionRequest, api_key: str | None
    ) -> CompletionResponse:
        return self._send(request, api_key)

    def _list_models(self, api_key: str | None) -> list[str]:
        self.calls.append("list")
        if self._listing_fails:
            raise _VendorError(ErrorClass.AUTH)
        return list(self._models)

    def estimate_tokens(self, request: CompletionRequest) -> int:
        return 1

    def classify_error(self, exc: Exception) -> ErrorClass:
        assert isinstance(exc, _VendorError)
        return exc.error_class


async def _complete(
    provider: RecoveringProvider, mode: str, api_key: str | None = None
) -> CompletionResponse:
    if mode == "async":
        return await provider.acomplete(_REQUEST, api_key=api_key)
    return provider.complete(_REQUEST, api_key=api_key)


@pytest.mark.parametrize("mode", ["sync", "async"])
@pytest.mark.parametrize(
    ("models", "calls"),
    [
        ({"acme-1-mini": None}, ["acme-1-mini"]),
        ({"acme-2-mini": None}, ["acme-1-mini", "list", "acme-2-mini"]),
        # A stand-in that is gone, or needs another request shape, is passed over.
        (
            {
                "acme-4-mini": ErrorClass.UNAVAILABLE,
                "acme-3-mini": ErrorClass.INVALID,
                "acme-2-mini": None,
            },
            ["acme-1-mini", "list", "acme-4-mini", "acme-3-mini", "acme-2-mini"],
        ),
    ],
)
async def test_complete_uses_the_closest_working_model(
    mode: str, models: dict[str, ErrorClass | None], calls: list[str]
) -> None:
    provider = _FakeVendor(models)

    response = await _complete(provider, mode)

    assert response.message.content == calls[-1]
    assert provider.calls == calls


@pytest.mark.parametrize("mode", ["sync", "async"])
@pytest.mark.parametrize(
    ("models", "listing_fails", "expected", "attempts"),
    [
        # Not about the model: no recovery at all.
        ({"acme-1-mini": ErrorClass.INVALID}, False, ErrorClass.INVALID, 1),
        ({}, True, ErrorClass.UNAVAILABLE, 2),
        ({"acme-9-ultra": None}, False, ErrorClass.UNAVAILABLE, 2),
        # Three stand-ins at most, then the original error.
        (
            {f"acme-{n}-mini": ErrorClass.INVALID for n in (2, 3, 4, 5)},
            False,
            ErrorClass.UNAVAILABLE,
            5,
        ),
        # A healthy stand-in that is busy must not cost a worse one.
        (
            {"acme-3-mini": ErrorClass.RATE_LIMIT, "acme-2-mini": None},
            False,
            ErrorClass.RATE_LIMIT,
            3,
        ),
    ],
)
async def test_complete_raises_when_no_stand_in_fits(
    mode: str,
    models: dict[str, ErrorClass | None],
    listing_fails: bool,
    expected: ErrorClass,
    attempts: int,
) -> None:
    provider = _FakeVendor(models, listing_fails=listing_fails)

    with pytest.raises(_VendorError) as excinfo:
        await _complete(provider, mode)

    assert excinfo.value.error_class is expected
    assert len(provider.calls) == attempts


async def test_a_stand_in_is_logged_once_and_remembered_for_that_key_only(
    caplog: pytest.LogCaptureFixture,
) -> None:
    provider = _FakeVendor({"acme-2-mini": None})

    with caplog.at_level(logging.WARNING):
        for key in ("secret-a", "secret-a", "secret-b"):
            provider.complete(_REQUEST, api_key=key)

    recovery = ["acme-1-mini", "list", "acme-2-mini"]
    assert provider.calls == [*recovery, "acme-2-mini", *recovery]
    assert (
        caplog.messages
        == ["acme:acme-1-mini is no longer available; using acme-2-mini"] * 2
    )
    assert "secret" not in caplog.text


def test_replacement_memory_expires_and_drops_the_oldest() -> None:
    now = 0.0
    memory = ReplacementMemory(ttl_seconds=10, max_entries=2, clock=lambda: now)
    for name in ("a", "b", "c"):
        memory.put((name, "k"), f"{name}-new")

    assert [memory.get((n, "k")) for n in "abc"] == [None, "b-new", "c-new"]
    now = 10.0
    assert memory.get(("c", "k")) is None


def test_gateway_moves_to_the_next_provider_when_no_model_is_left(
    make_gateway: Callable[..., ModelGateway],
    make_tenant: Callable[..., TenantContext],
) -> None:
    backup = MockProvider("mock:backup", tier=ModelTier.CHEAP, reply="backup")
    tenant = make_tenant()

    result = make_gateway(_FakeVendor({}), backup).dispatch(_REQUEST, tenant)

    assert result.final_message.content == "backup"


def test_gateway_names_the_missing_model_when_it_was_the_only_option(
    make_gateway: Callable[..., ModelGateway],
    make_tenant: Callable[..., TenantContext],
) -> None:
    with pytest.raises(ModelDispatcherError, match="acme:acme-1-mini") as excinfo:
        make_gateway(_FakeVendor({})).dispatch(_REQUEST, make_tenant())

    assert excinfo.value.error_code == "provider_unavailable"


def _status_error(sdk: str, status: int, code: str | None = None) -> Exception:
    """A real SDK exception carrying ``status`` and, for OpenAI, an error code."""
    module = pytest.importorskip(sdk)
    if sdk == "google.genai.errors":
        error: Exception = module.ClientError(status, {"error": {"message": "x"}})
        return error
    cls = module.NotFoundError if status == 404 else module.BadRequestError
    error = cls.__new__(cls)
    error.status_code = status  # type: ignore[attr-defined]
    error.code = code  # type: ignore[attr-defined]
    return error


@pytest.mark.parametrize(
    ("provider", "sdk", "status", "code", "expected"),
    [
        (OpenAIProvider(model="m"), "openai", 404, None, ErrorClass.UNAVAILABLE),
        (GroqProvider(), "openai", 400, "model_decommissioned", ErrorClass.UNAVAILABLE),
        (GroqProvider(), "openai", 400, "other", ErrorClass.INVALID),
        (AnthropicProvider(), "anthropic", 404, None, ErrorClass.UNAVAILABLE),
        (
            GeminiProvider(model="m"),
            "google.genai.errors",
            404,
            None,
            ErrorClass.UNAVAILABLE,
        ),
        (
            GeminiProvider(model="m"),
            "google.genai.errors",
            400,
            None,
            ErrorClass.INVALID,
        ),
    ],
)
def test_classify_error_recognises_a_retired_model(
    provider: RecoveringProvider,
    sdk: str,
    status: int,
    code: str | None,
    expected: ErrorClass,
) -> None:
    assert provider.classify_error(_status_error(sdk, status, code)) is expected


def test_openai_lists_only_usable_chat_models(monkeypatch: pytest.MonkeyPatch) -> None:
    openai = pytest.importorskip("openai")
    rows = [
        SimpleNamespace(id="gpt-6-luna"),
        SimpleNamespace(id="gpt-old", active=False),
        SimpleNamespace(id="gpt-tiny", context_window=4096),
        SimpleNamespace(id="whisper-9"),
    ]
    page = SimpleNamespace(data=rows)
    client = SimpleNamespace(models=SimpleNamespace(list=lambda: page))
    monkeypatch.setattr(openai, "OpenAI", lambda **_: client)

    assert OpenAIProvider(model="m")._list_models("k") == ["gpt-6-luna"]
    assert GroqProvider()._list_models("k") == ["gpt-6-luna", "whisper-9"]
