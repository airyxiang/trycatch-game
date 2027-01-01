from __future__ import annotations

import asyncio
import json
import os
import time
from typing import Any, Final, TYPE_CHECKING

if TYPE_CHECKING:
    import redis.asyncio as redis

from webapp.schemas import SessionModel


_REDIS: Any | None = None
_REDIS_LOOP: asyncio.AbstractEventLoop | None = None
_KEY_PREFIX: Final[str] = "game:session:"
_MAX_MEMORY_SESSIONS: Final[int] = 2048
_MEMORY_SESSIONS: dict[str, tuple[float, str]] = {}
_MEMORY_LOCK = asyncio.Lock()


def store_backend() -> str:
    return os.environ.get("STORE_BACKEND", "memory").strip().lower()


def redis_url() -> str | None:
    url = os.environ.get("REDIS_URL")
    if url is None:
        return None
    url = url.strip()
    return url or None


def get_redis() -> Any:
    global _REDIS
    global _REDIS_LOOP

    url = redis_url()
    if url is None:
        raise RuntimeError("Redis is not configured (REDIS_URL missing).")

    import redis.asyncio as redis  # local import; optional dependency

    loop = asyncio.get_running_loop()
    if _REDIS is None or _REDIS_LOOP is not loop:
        _REDIS = redis.from_url(url, decode_responses=True)
        _REDIS_LOOP = loop
    return _REDIS


async def close_redis() -> None:
    global _REDIS
    global _REDIS_LOOP

    if _REDIS is None:
        return
    await _REDIS.close()
    _REDIS = None
    _REDIS_LOOP = None
    async with _MEMORY_LOCK:
        _MEMORY_SESSIONS.clear()


def session_key(game_id: str) -> str:
    return f"{_KEY_PREFIX}{game_id}"


async def _memory_cleanup(now: float) -> None:
    if not _MEMORY_SESSIONS:
        return
    expired = [k for k, (exp, _) in _MEMORY_SESSIONS.items() if exp <= now]
    for k in expired:
        _MEMORY_SESSIONS.pop(k, None)


async def load_session(game_id: str) -> SessionModel | None:
    key = session_key(game_id)

    if store_backend() == "redis":
        try:
            raw = await get_redis().get(key)
        except Exception:
            raw = None
        if raw is None:
            return None
        data = json.loads(raw)
        return SessionModel.model_validate(data)

    now = time.time()
    async with _MEMORY_LOCK:
        await _memory_cleanup(now)
        item = _MEMORY_SESSIONS.get(key)
        if item is None:
            return None
        exp, raw = item
        if exp <= now:
            _MEMORY_SESSIONS.pop(key, None)
            return None
    data = json.loads(raw)
    return SessionModel.model_validate(data)


async def save_session(session: SessionModel) -> None:
    payload = json.dumps(session.model_dump(mode="json"))

    key = session_key(session.game_id)
    if store_backend() == "redis":
        try:
            await get_redis().set(key, payload, ex=session.ttl_seconds)
            return
        except Exception:
            return

    exp = time.time() + int(session.ttl_seconds)
    async with _MEMORY_LOCK:
        if len(_MEMORY_SESSIONS) >= _MAX_MEMORY_SESSIONS:
            _MEMORY_SESSIONS.pop(next(iter(_MEMORY_SESSIONS)), None)
        _MEMORY_SESSIONS[key] = (exp, payload)
