"""Keep a vendor adapter working after the vendor retires its model.

When a call fails because the model no longer exists, :class:`RecoveringProvider`
asks the vendor what the same key can use now and retries on the closest models.
Any other failure, or no working stand-in, raises the original error so the
fallback chain can move on to the next provider.
"""

from __future__ import annotations

import asyncio
import copy
import logging
import threading
import time
from abc import abstractmethod
from collections.abc import Callable
from typing import ClassVar, Self

from typing_extensions import override

from ..types import CompletionRequest, CompletionResponse, ErrorClass
from .base import ModelProvider
from .model_ranking import rank_replacements

__all__ = ["LIST_TIMEOUT_SECONDS", "RecoveringProvider", "ReplacementMemory"]

logger = logging.getLogger(__name__)

LIST_TIMEOUT_SECONDS = 10.0
"""Listing models is a recovery step, never worth a long wait."""

# Vendors list some models that a given key still can't call, and some that need
# a request shape this package doesn't send. Few enough that a failure stays quick.
_MAX_STAND_INS = 3
_STAND_IN_REFUSED = frozenset({ErrorClass.UNAVAILABLE, ErrorClass.INVALID})


class ReplacementMemory:
    """Stand-ins that worked, so later calls skip the failing model.

    Entries expire, so a model that was only briefly missing is tried again.
    """

    def __init__(
        self,
        *,
        ttl_seconds: float = 3600.0,
        max_entries: int = 1024,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self._ttl = ttl_seconds
        self._max_entries = max_entries
        self._clock = clock
        self._entries: dict[tuple[str, int], tuple[str, float]] = {}
        self._lock = threading.Lock()

    def get(self, key: tuple[str, int]) -> str | None:
        """Return the remembered stand-in, or ``None`` if absent or expired."""
        with self._lock:
            entry = self._entries.get(key)
            if entry is None:
                return None
            model, expires = entry
            if self._clock() >= expires:
                del self._entries[key]
                return None
            return model

    def put(self, key: tuple[str, int], model: str) -> None:
        """Remember ``model``, dropping the oldest entry when full."""
        with self._lock:
            self._entries.pop(key, None)
            if len(self._entries) >= self._max_entries:
                del self._entries[next(iter(self._entries))]
            self._entries[key] = (model, self._clock() + self._ttl)


class RecoveringProvider(ModelProvider):
    """A :class:`ModelProvider` that replaces a retired model by itself.

    Subclasses implement :meth:`_send`, :meth:`_asend` and :meth:`_list_models`
    in terms of ``self._model``. A subclass that overrides :meth:`complete` or
    :meth:`acomplete` opts that path out of recovery.
    """

    _KNOWN_GOOD: ClassVar[tuple[str, ...]] = ()
    """Stand-ins to accept when the model's whole line is gone, best first."""

    _memory: ClassVar[ReplacementMemory] = ReplacementMemory()

    _model: str
    _api_key: str | None

    @abstractmethod
    def _send(
        self, request: CompletionRequest, api_key: str | None
    ) -> CompletionResponse:
        """Make one synchronous vendor call for ``self._model``."""
        ...

    @abstractmethod
    async def _asend(
        self, request: CompletionRequest, api_key: str | None
    ) -> CompletionResponse:
        """Make one asynchronous vendor call for ``self._model``."""
        ...

    @abstractmethod
    def _list_models(self, api_key: str | None) -> list[str]:
        """Return the ids of the vendor's models that this key can use."""
        ...

    @override
    def complete(
        self, request: CompletionRequest, *, api_key: str | None = None
    ) -> CompletionResponse:
        """Complete ``request``, on the closest current model if ours is retired."""
        current = self._current(api_key)
        try:
            return current._send(request, api_key)
        except Exception as exc:
            if self.classify_error(exc) is not ErrorClass.UNAVAILABLE:
                raise
            for stand_in in self._stand_ins(current._model, api_key):
                try:
                    response = stand_in._send(request, api_key)
                except Exception as refusal:
                    if self.classify_error(refusal) not in _STAND_IN_REFUSED:
                        raise
                    continue
                self._remember(stand_in._model, api_key)
                return response
            raise

    @override
    async def acomplete(
        self, request: CompletionRequest, *, api_key: str | None = None
    ) -> CompletionResponse:
        """Async counterpart of :meth:`complete`."""
        current = self._current(api_key)
        try:
            return await current._asend(request, api_key)
        except Exception as exc:
            if self.classify_error(exc) is not ErrorClass.UNAVAILABLE:
                raise
            stand_ins = await asyncio.to_thread(
                self._stand_ins, current._model, api_key
            )
            for stand_in in stand_ins:
                try:
                    response = await stand_in._asend(request, api_key)
                except Exception as refusal:
                    if self.classify_error(refusal) not in _STAND_IN_REFUSED:
                        raise
                    continue
                self._remember(stand_in._model, api_key)
                return response
            raise

    def _with_model(self, model: str) -> Self:
        """Return this adapter pointed at another model."""
        clone = copy.copy(self)
        clone._model = model
        return clone

    def _current(self, api_key: str | None) -> Self:
        """Return the adapter to try first: a remembered stand-in, or ourselves."""
        model = self._memory.get(self._memory_key(api_key))
        return self if model is None else self._with_model(model)

    def _stand_ins(self, failed: str, api_key: str | None) -> list[Self]:
        """Return adapters for the closest models the vendor offers now."""
        try:
            available = self._list_models(api_key)
        except Exception as exc:  # noqa: BLE001 - the original error is raised instead
            logger.warning(
                "could not list the vendor's models",
                extra={"provider": self.name, "error": type(exc).__name__},
            )
            return []
        ranked = rank_replacements(self._model, available, self._KNOWN_GOOD)
        return [self._with_model(m) for m in ranked if m != failed][:_MAX_STAND_INS]

    def _remember(self, model: str, api_key: str | None) -> None:
        """Use ``model`` from now on for this key, and say so in the log."""
        self._memory.put(self._memory_key(api_key), model)
        logger.warning(
            f"{self.name} is no longer available; using {model}",
            extra={"provider": self.name, "replacement": model},
        )

    def _memory_key(self, api_key: str | None) -> tuple[str, int]:
        """Identify our model and the key in use, without keeping the key itself.

        ``hash`` is salted per process, so the value means nothing outside it.
        """
        return self.name, hash(api_key or self._api_key)
