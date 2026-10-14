"""Redis cache با fallback درون‌حافظه‌ای (برای توسعه بدون Redis)."""
from __future__ import annotations

import json
import time
from typing import Any

from app.config import settings


class Cache:
    def __init__(self) -> None:
        self._mem: dict[str, tuple[float, str]] = {}
        self._redis = None
        try:
            import redis.asyncio as aioredis

            self._redis = aioredis.from_url(
                settings.REDIS_URL, decode_responses=True
            )
        except Exception:  # noqa
            self._redis = None

    async def set(self, key: str, value: str, ttl: int = 300) -> None:
        if self._redis is not None:
            try:
                await self._redis.set(key, value, ex=ttl)
                return
            except Exception:  # noqa
                pass
        self._mem[key] = (time.time() + ttl, value)

    async def set_if_absent(self, key: str, value: str, ttl: int) -> bool:
        """Store only if missing; used for cross-request notification cooldowns."""
        if self._redis is not None:
            try:
                return bool(await self._redis.set(key, value, ex=ttl, nx=True))
            except Exception:  # noqa
                pass
        item = self._mem.get(key)
        now = time.time()
        if item and item[0] > now:
            return False
        self._mem[key] = (now + ttl, value)
        return True

    async def delete(self, key: str) -> None:
        if self._redis is not None:
            try:
                await self._redis.delete(key)
                return
            except Exception:  # noqa
                pass
        self._mem.pop(key, None)

    async def get(self, key: str) -> str | None:
        if self._redis is not None:
            try:
                return await self._redis.get(key)
            except Exception:  # noqa
                pass
        item = self._mem.get(key)
        if not item:
            return None
        expires, value = item
        if expires < time.time():
            self._mem.pop(key, None)
            return None
        return value

    async def incr(self, key: str, ttl: int = 60) -> int:
        """شمارنده با انقضا (rate-limit)."""
        if self._redis is not None:
            try:
                v = await self._redis.incr(key)
                if v == 1:
                    await self._redis.expire(key, ttl)
                return int(v)
            except Exception:  # noqa
                pass
        item = self._mem.get(key)
        now = time.time()
        if not item or item[0] < now:
            self._mem[key] = (now + ttl, "1")
            return 1
        v = int(item[1]) + 1
        self._mem[key] = (item[0], str(v))
        return v


cache = Cache()
