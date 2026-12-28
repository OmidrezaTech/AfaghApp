"""Regression tests; provider calls are mocked, no real messages or credentials."""
import json
import os
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

os.environ.setdefault("JWT_SECRET", "test-only-secret-for-afagh-regression-0000000")

import httpx
from fastapi import HTTPException

from app.routers import setup
from app.auth_protocol import make_challenge
from app.services import sms


FAKE_KEY = "test-console-key"
PHONE = "09120000000"


class SmsTransportTests(unittest.IsolatedAsyncioTestCase):
    async def test_console_pattern_payload_without_username_or_sender(self):
        captured = []

        def handler(request):
            captured.append(request)
            return httpx.Response(200, json={"recId": "123456789012345678", "status": ""})

        real_client = httpx.AsyncClient
        with patch.object(sms.httpx, "AsyncClient", side_effect=lambda **kw: real_client(
            transport=httpx.MockTransport(handler), **kw
        )):
            ok, _ = await sms.send_melipayamak_pattern(
                None, PHONE, ["12345"], body_id="378438",
                config={"mode": "console", "user": "", "api_key": FAKE_KEY, "sender": ""},
            )
        self.assertTrue(ok)
        self.assertEqual(len(captured), 1)
        self.assertEqual(str(captured[0].url), f"{sms.MELIPAYAMAK_CONSOLE}/send/shared/{FAKE_KEY}")
        self.assertEqual(json.loads(captured[0].content), {
            "to": PHONE, "bodyId": 378438, "args": ["12345"],
        })

    async def test_console_rejection_does_not_report_success_or_leak_key(self):
        real_client = httpx.AsyncClient
        with patch.object(sms.httpx, "AsyncClient", side_effect=lambda **kw: real_client(
            transport=httpx.MockTransport(lambda _: httpx.Response(
                400, json={"status": f"Invalid key {FAKE_KEY}"},
            )), **kw
        )):
            ok, data, message = await sms._call_meli_console("send/shared", FAKE_KEY, {})
        self.assertFalse(ok)
        self.assertEqual(data, {})
        self.assertNotIn(FAKE_KEY, message)

    async def test_legacy_authentication_and_explicit_rejection(self):
        captured = []

        def handler(request):
            captured.append(request)
            return httpx.Response(200, json={"Value": "-110", "RetStatus": 35, "StrRetStatus": "InvalidData"})

        real_client = httpx.AsyncClient
        with patch.object(sms.httpx, "AsyncClient", side_effect=lambda **kw: real_client(
            transport=httpx.MockTransport(handler), **kw
        )):
            ok, _ = await sms.send_melipayamak_pattern(
                None, PHONE, ["12345"], body_id="378438",
                config={"mode": "legacy", "user": "sample", "api_key": "legacy-test-key", "sender": ""},
            )
        self.assertFalse(ok)
        self.assertEqual(str(captured[0].url), sms.MELIPAYAMAK_PATTERN)
        from urllib.parse import parse_qs
        self.assertEqual(parse_qs(captured[0].content.decode())["password"], ["legacy-test-key"])

    async def test_rest_shared_number_exact_payload_and_success(self):
        captured = []
        real_client = httpx.AsyncClient
        def handler(request):
            captured.append(request)
            return httpx.Response(200, json={"Value": "123456789012345678", "RetStatus": 1, "StrRetStatus": "Ok"})
        with patch.object(sms.httpx, "AsyncClient", side_effect=lambda **kw: real_client(
            transport=httpx.MockTransport(handler), **kw
        )):
            ok, _ = await sms.send_melipayamak_pattern(
                None, PHONE, ["12345", "second"], body_id="378438",
                config={"mode": "legacy", "user": "sample-user", "api_key": "rest+key/=", "sender": ""},
            )
        self.assertTrue(ok)
        self.assertEqual(len(captured), 1)
        self.assertEqual(str(captured[0].url), "https://rest.payamak-panel.com/api/SendSMS/BaseServiceNumber")
        self.assertEqual(captured[0].method, "POST")
        from urllib.parse import parse_qs
        self.assertEqual(parse_qs(captured[0].content.decode()), {
            "username": ["sample-user"], "password": ["rest+key/="],
            "to": [PHONE], "bodyId": ["378438"], "text": ["12345;second"],
        })

    async def test_console_balance_uses_get(self):
        captured = []

        def handler(request):
            captured.append(request)
            return httpx.Response(200, json={"amount": 500, "status": ""})

        real_client = httpx.AsyncClient
        with patch.object(sms, "_melipayamak_config", AsyncMock(return_value={
            "mode": "console", "user": "", "api_key": FAKE_KEY, "sender": "",
        })), patch.object(sms.httpx, "AsyncClient", side_effect=lambda **kw: real_client(
            transport=httpx.MockTransport(handler), **kw
        )):
            result = await sms.check_connection(None)
        self.assertTrue(result["ok"])
        self.assertEqual(result["credit"], 500)
        self.assertEqual(captured[0].method, "GET")

    async def test_console_full_url_is_rejected_before_http(self):
        with patch.object(sms.httpx, "AsyncClient") as client:
            ok, _, _ = await sms._call_meli_console("send/shared", "https://example.com/api/test", {})
        self.assertFalse(ok)
        client.assert_not_called()


class SetupTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.db = AsyncMock()
        self.request = SimpleNamespace(headers={"origin": "https://afaghapp.ir"})
        self.body = setup.BeginSetup(
            phone=PHONE, firstName="Sample", lastName="Owner",
            smsApiMode="console", smsApiKey=f" {FAKE_KEY} ", testMode=False,
        )
        self.cache = AsyncMock()
        self.cache.set_if_absent.return_value = True
        self.cache.incr.return_value = 1

    async def test_success_stages_encrypted_config_without_committing_or_exposing_code(self):
        with patch.object(setup, "_authorize", AsyncMock()), patch.object(
            setup, "otp_resend_cooldown_seconds", AsyncMock(return_value=180),
        ), patch.object(setup, "cache", self.cache), patch.object(
            setup, "encrypt_setting", return_value="enc:v1:fake-ciphertext",
        ), patch.object(setup, "send_melipayamak_pattern", AsyncMock(return_value=(True, "OK"))) as sender:
            result = await setup.request_setup_otp(self.body, self.request, self.db)
        self.assertTrue(result["ok"])
        self.assertNotIn("devCode", result)
        self.db.commit.assert_not_awaited()
        self.assertEqual(sender.await_args.kwargs["config"]["api_key"], FAKE_KEY)
        key, payload = self.cache.set.await_args.args
        self.assertEqual(key, f"setup-challenge-v3:{PHONE}")
        self.assertNotIn(FAKE_KEY, payload)
        self.assertEqual(json.loads(payload)["config"]["melipayamak_api_mode"], "console")

    async def test_failed_send_releases_cooldown_and_never_stages_challenge(self):
        with patch.object(setup, "_authorize", AsyncMock()), patch.object(
            setup, "otp_resend_cooldown_seconds", AsyncMock(return_value=180),
        ), patch.object(setup, "cache", self.cache), patch.object(
            setup, "encrypt_setting", return_value="enc:v1:fake-ciphertext",
        ), patch.object(setup, "send_melipayamak_pattern", AsyncMock(return_value=(False, "Rejected"))):
            with self.assertRaises(HTTPException) as exc:
                await setup.request_setup_otp(self.body, self.request, self.db)
        self.assertEqual(exc.exception.status_code, 502)
        self.cache.delete.assert_awaited_once_with(f"setup-otp:{PHONE}")
        self.cache.set.assert_not_awaited()
        self.db.commit.assert_not_awaited()

    async def test_invalid_setup_key_does_not_contact_provider(self):
        self.body.smsApiKey = "https://example.com/api/token"
        with patch.object(setup, "_authorize", AsyncMock()), patch.object(
            setup, "send_melipayamak_pattern", AsyncMock(),
        ) as sender:
            with self.assertRaises(HTTPException) as exc:
                await setup.request_setup_otp(self.body, self.request, self.db)
        self.assertEqual(exc.exception.status_code, 400)
        sender.assert_not_awaited()

    async def test_regular_login_otp_is_not_a_setup_challenge(self):
        self.cache.get.return_value = None
        with patch.object(setup, "_authorize", AsyncMock()), patch.object(setup, "cache", self.cache):
            with self.assertRaises(HTTPException) as exc:
                await setup.complete_setup(setup.CompleteSetup(
                    phone=PHONE, code="12345", firstName="Sample", lastName="Owner", password="QA-long-password",
                ), self.request, self.db)
        self.assertEqual(exc.exception.status_code, 400)
        self.cache.get.assert_awaited_once_with(f"setup-challenge-v3:{PHONE}")
        self.db.commit.assert_not_awaited()


    async def test_otp_attempt_limit_and_non_ascii_rejection(self):
        self.cache.get.return_value = make_challenge(setup.settings.JWT_SECRET, "setup", PHONE, "12345", config={}, owner_version=setup.owner_password_version(setup._configured_owner_hash()))
        self.cache.incr.side_effect = [1, 2, 3, 4, 5, 6]
        with patch.object(setup, "_authorize", AsyncMock()), patch.object(setup, "cache", self.cache):
            for code in ("²²²²²", "00000", "00000", "00000", "00000", "12345"):
                with self.assertRaises(HTTPException) as exc:
                    await setup.complete_setup(setup.CompleteSetup(
                        phone=PHONE, code=code, firstName="Sample", lastName="Owner", password="QA-long-password",
                    ), self.request, self.db)
                self.assertEqual(exc.exception.status_code, 429 if code == "12345" else 400)
        self.assertEqual(self.cache.incr.await_count, 6)
        self.db.commit.assert_not_awaited()


if __name__ == "__main__":
    unittest.main()
