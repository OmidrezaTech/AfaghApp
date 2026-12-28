"""Offline and dependency-free regressions for security primitives and cache behavior."""
import asyncio
import importlib.util
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from app.auth_protocol import make_challenge, read_challenge, verify_challenge
from app.setup_protocol import (create_owner_password_hash, valid_owner_password_hash,
                                verify_owner_password, owner_password_version, trusted_setup_origin)
from app.passwords import DUMMY_PASSWORD_HASH, verify_password
from app.order_access import can_read_order, can_type_in_order

SECRET = "synthetic-secret-for-tests-00000000000000"
PHONE = "09000000001"


class SecurityProtocolTests(unittest.TestCase):
    def test_setup_password_is_required_and_matches_without_token_or_ip(self):
        configured = create_owner_password_hash("QA-owner-password")
        self.assertTrue(valid_owner_password_hash(configured))
        self.assertNotIn("QA-owner-password", configured)
        self.assertNotIn("$", configured)
        self.assertTrue(verify_owner_password("QA-owner-password", configured))
        for invalid in (None, "", "short", "QA-owner-password ", "different-password"):
            self.assertFalse(verify_owner_password(invalid, configured))
        self.assertFalse(verify_owner_password("QA-owner-password", ""))
        self.assertFalse(verify_owner_password("QA-owner-password", "invalid"))

    def test_setup_verifier_is_salted_and_rotation_changes_otp_version(self):
        first = create_owner_password_hash("QA-owner-password")
        second = create_owner_password_hash("QA-owner-password")
        self.assertNotEqual(first, second)
        self.assertNotEqual(owner_password_version(first), owner_password_version(second))
        self.assertEqual(owner_password_version(""), "")
        self.assertFalse(valid_owner_password_hash(first + "\n"))
        for invalid in ("short", " " * 12, "x" * 1025):
            with self.assertRaises(ValueError):
                create_owner_password_hash(invalid)

    def test_production_rejects_spoofed_local_origin(self):
        self.assertFalse(trusted_setup_origin("http://localhost:9999", "https://afaghapp.ir", allow_local=False))
        self.assertTrue(trusted_setup_origin("https://afaghapp.ir", "https://afaghapp.ir", allow_local=False))

    def test_nonce_and_purpose_bound_otp(self):
        raw = make_challenge(SECRET, "login", PHONE, "12345")
        self.assertNotIn('"code"', raw)
        self.assertNotEqual(raw, make_challenge(SECRET, "login", PHONE, "12345"))
        record = read_challenge(raw)
        self.assertTrue(verify_challenge(record, SECRET, "login", PHONE, "12345"))
        for secret, purpose, phone, code in (
            ("other", "login", PHONE, "12345"), (SECRET, "setup", PHONE, "12345"),
            (SECRET, "login", "09000000002", "12345"), (SECRET, "login", PHONE, "²²²²²"),
            (SECRET, "login", PHONE, "54321"),
        ):
            self.assertFalse(verify_challenge(record, secret, purpose, phone, code))

    def test_legacy_and_malformed_challenges_fail_closed(self):
        for raw in (None, "12345", '{"code":"12345"}', "invalid", "[]", '{"nonce": 1, "digest": false}'):
            self.assertFalse(read_challenge(raw))

    def test_password_dummy_never_authenticates(self):
        self.assertFalse(verify_password("sample-password", DUMMY_PASSWORD_HASH))


class OrderPermissionTests(unittest.TestCase):
    def test_unrelated_customer_cannot_join_order(self):
        self.assertFalse(can_read_order(30, "customer", None, 10, 20, 1))
        self.assertFalse(can_type_in_order(30, "customer", 10, 20))

    def test_participants_and_matching_manager(self):
        self.assertTrue(can_read_order(10, "customer", None, 10, 20, 1))
        self.assertTrue(can_read_order(20, "operator", 1, 10, 20, 1))
        self.assertTrue(can_read_order(50, "institute_manager", 1, 10, 20, 1))
        self.assertFalse(can_read_order(50, "institute_manager", 2, 10, 20, 1))

    def test_staff_is_read_only_and_nonparty_cannot_type(self):
        self.assertTrue(can_read_order(99, "admin", None, 10, 20, None))
        self.assertFalse(can_type_in_order(99, "admin", 10, 20))
        self.assertTrue(can_type_in_order(10, "customer", 10, 20))


def load_cache():
    file = Path(__file__).resolve().parents[1] / "app" / "services" / "cache.py"
    spec = importlib.util.spec_from_file_location("isolated_security_cache", file)
    module = importlib.util.module_from_spec(spec)
    with patch.dict(sys.modules, {"app.config": SimpleNamespace(settings=SimpleNamespace(PRODUCTION=False, REDIS_URL="redis://localhost"))}):
        spec.loader.exec_module(module)
    return module


class CacheTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.module = load_cache()
        self.cache = self.module.Cache()
        self.cache._redis = None

    async def test_only_one_parallel_consumer(self):
        await self.cache.set("challenge", "sealed")
        results = await asyncio.gather(*[self.cache.compare_delete("challenge", "sealed") for _ in range(20)])
        self.assertEqual(results.count(True), 1)
        self.assertIsNone(await self.cache.get("challenge"))

    async def test_compare_delete_does_not_consume_new_challenge(self):
        await self.cache.set("challenge", "new")
        self.assertFalse(await self.cache.compare_delete("challenge", "old"))
        self.assertEqual(await self.cache.get("challenge"), "new")

    async def test_production_redis_failure_never_falls_back(self):
        strict = self.module.Cache(strict=True)
        strict._redis = AsyncMock()
        for method in ("get", "set", "delete", "eval"):
            getattr(strict._redis, method).side_effect = OSError("Redis unavailable")
        for operation, args in (
            ("get", ["key"]), ("set", ["key", "value"]), ("delete", ["key"]),
            ("incr", ["key"]), ("set_if_absent", ["key", "value", 10]),
            ("compare_delete", ["key", "value"]),
        ):
            with self.subTest(operation=operation):
                with self.assertRaises(self.module.CacheUnavailable):
                    await getattr(strict, operation)(*args)
        self.assertEqual(strict._mem, {})

    async def test_counter_expires_and_is_atomic_in_memory(self):
        with patch.object(self.module, "_clock", return_value=100):
            values = await asyncio.gather(*[self.cache.incr("rate", ttl=10) for _ in range(20)])
            self.assertEqual(sorted(values), list(range(1, 21)))
        with patch.object(self.module, "_clock", return_value=111):
            self.assertEqual(await self.cache.incr("rate", ttl=10), 1)
