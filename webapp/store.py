from __future__ import annotations

import asyncio
import json
import os
from typing import Final

import redis.asyncio as redis

from webapp.schemas import SessionModel


_REDIS: redis.Redis | None = None
_REDIS_LOOP: asyncio.AbstractEventLoop | None = None
_KEY_PREFIX: Final[str] = "game:session:"


def redis_url() -> str:
    return os.environ.get("REDIS_URL", "redis://localhost:6379/0")


def get_redis() -> redis.Redis:
    global _REDIS
    global _REDIS_LOOP

    loop = asyncio.get_running_loop()
    if _REDIS is None or _REDIS_LOOP is not loop:
        _REDIS = redis.from_url(redis_url(), decode_responses=True)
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


def session_key(game_id: str) -> str:
    return f"{_KEY_PREFIX}{game_id}"


async def load_session(game_id: str) -> SessionModel | None:
    raw = await get_redis().get(session_key(game_id))
    if raw is None:
        return None
    data = json.loads(raw)
    return SessionModel.model_validate(data)


async def save_session(session: SessionModel) -> None:
    payload = json.dumps(session.model_dump(mode="json"))
    await get_redis().set(session_key(session.game_id), payload, ex=session.ttl_seconds)
