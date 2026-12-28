"""Redis cache. Authentication uses a fail-closed instance in production."""
from __future__ import annotations

import time

_clock = time.monotonic

from app.config import settings


class CacheUnavailable(RuntimeError):
    """Security state cannot be accessed; do not bypass rate limits."""


class Cache:
    def __init__(self, *, strict: bool = False) -> None:
        self._mem: dict[str, tuple[float, str]] = {}
        self._next_cleanup = 0.0
        self._strict = strict
        self._redis = None
        try:
            import redis.asyncio as aioredis

            self._redis = aioredis.from_url(
                settings.REDIS_URL, decode_responses=True,
                socket_connect_timeout=2, socket_timeout=2,
            )
        except Exception:
            pass

    def _fallback(self) -> None:
        if self._strict:
            raise CacheUnavailable("Security cache unavailable")
        now = _clock()
        if now >= self._next_cleanup:
            self._mem = {key: item for key, item in self._mem.items() if item[0] > now}
            self._next_cleanup = now + 60

    async def set(self, key: str, value: str, ttl: int = 300) -> None:
        if self._redis is not None:
            try:
                await self._redis.set(key, value, ex=ttl)
                return
            except Exception:
                pass
        self._fallback()
        self._mem[key] = (_clock() + ttl, value)

    async def set_if_absent(self, key: str, value: str, ttl: int) -> bool:
        if self._redis is not None:
            try:
                return bool(await self._redis.set(key, value, ex=ttl, nx=True))
            except Exception:
                pass
        self._fallback()
        now = _clock()
        item = self._mem.get(key)
        if item and item[0] > now:
            return False
        self._mem[key] = (now + ttl, value)
        return True

    async def delete(self, key: str) -> None:
        if self._redis is not None:
            try:
                await self._redis.delete(key)
                return
            except Exception:
                pass
        self._fallback()
        self._mem.pop(key, None)

    async def get(self, key: str) -> str | None:
        if self._redis is not None:
            try:
                return await self._redis.get(key)
            except Exception:
                pass
        self._fallback()
        item = self._mem.get(key)
        if not item:
            return None
        expires, value = item
        if expires <= _clock():
            self._mem.pop(key, None)
            return None
        return value

    async def incr(self, key: str, ttl: int = 60) -> int:
        """Atomic increment + expiry, including when a worker crashes."""
        if self._redis is not None:
            try:
                return int(await self._redis.eval(
                    "local n=redis.call('INCR',KEYS[1]); "
                    "if n==1 or redis.call('TTL',KEYS[1])<0 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end; return n",
                    1, key, ttl,
                ))
            except Exception:
                pass
        self._fallback()
        item = self._mem.get(key)
        now = _clock()
        if not item or item[0] <= now:
            self._mem[key] = (now + ttl, "1")
            return 1
        value = int(item[1]) + 1
        self._mem[key] = (item[0], str(value))
        return value

    async def compare_delete(self, key: str, expected: str) -> bool:
        """Consume exactly one matching challenge, even across workers."""
        if self._redis is not None:
            try:
                return bool(await self._redis.eval(
                    "if redis.call('GET',KEYS[1])==ARGV[1] then "
                    "return redis.call('DEL',KEYS[1]) else return 0 end",
                    1, key, expected,
                ))
            except Exception:
                pass
        self._fallback()
        item = self._mem.get(key)
        if not item or item[0] <= _clock() or item[1] != expected:
            return False
        self._mem.pop(key, None)
        return True


cache = Cache()
security_cache = Cache(strict=settings.PRODUCTION)
