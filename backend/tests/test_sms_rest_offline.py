"""Exercise the real service transport selection without network or installed web stack.

Full HTTPX/ASGI integration is separately covered in test_setup_sms.py and
test_setup_integration.py; this suite stubs only the external HTTP client.
"""
import importlib.util
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch


def load_sms_service():
    file = Path(__file__).resolve().parents[1] / "app" / "services" / "sms.py"
    spec = importlib.util.spec_from_file_location("offline_sms_service", file)
    module = importlib.util.module_from_spec(spec)
    httpx = SimpleNamespace(AsyncClient=MagicMock(), HTTPStatusError=type("HTTPStatusError", (Exception,), {}), RequestError=type("RequestError", (Exception,), {}))
    stubs = {
        "httpx": httpx,
        "sqlalchemy": SimpleNamespace(select=MagicMock()),
        "sqlalchemy.ext.asyncio": SimpleNamespace(AsyncSession=object),
        "app.models.settings": SimpleNamespace(SystemSetting=object),
        "app.config": SimpleNamespace(settings=SimpleNamespace()),
    }
    with patch.dict(sys.modules, stubs):
        spec.loader.exec_module(module)
    return module


class RestTransportOfflineTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.sms = load_sms_service()
        self.client = AsyncMock()
        self.sms.httpx.AsyncClient.return_value.__aenter__.return_value = self.client
        self.config = {"mode": "legacy", "user": "qa-account", "api_key": "qa-rest+key/=", "sender": ""}
        self.phone = "09000000001"

    def response(self, **data):
        result = MagicMock(status_code=200)
        result.json.return_value = data
        self.client.post.return_value = result

    async def test_real_rest_path_payload_and_success(self):
        self.response(Value="123456789012345678", RetStatus=1, StrRetStatus="Ok")
        ok, message = await self.sms.send_melipayamak_pattern(None, self.phone, ["12345", "second"], body_id="378438", config=self.config)
        self.assertTrue(ok, message)
        self.client.post.assert_awaited_once_with(
            "https://rest.payamak-panel.com/api/SendSMS/BaseServiceNumber",
            data={"username": "qa-account", "password": "qa-rest+key/=", "to": self.phone, "bodyId": 378438, "text": "12345;second"},
        )
        self.assertFalse(self.sms.httpx.AsyncClient.call_args.kwargs["follow_redirects"])

    async def test_rejected_rest_credentials_do_not_try_console(self):
        self.response(Value="-110", RetStatus=35, StrRetStatus="InvalidData")
        ok, message = await self.sms.send_melipayamak_pattern(None, self.phone, ["12345"], body_id="378438", config=self.config)
        self.assertFalse(ok)
        self.assertIn("API Key", message)
        self.assertEqual(self.client.post.await_count, 1)
        self.assertNotIn(self.config["api_key"], message)

    async def test_console_rejection_does_not_send_second_request(self):
        self.response(status="کلید کنسول معتبر نیست")
        ok, message = await self.sms.send_melipayamak_pattern(None, self.phone, ["12345"], body_id="378438", config={**self.config, "mode": "console", "api_key": "wrong-console-key"})
        self.assertFalse(ok)
        self.assertIn("REST", message)
        self.assertEqual(self.client.post.await_count, 1)

    async def test_missing_rest_username_rejected_before_provider(self):
        ok, message = await self.sms.send_melipayamak_pattern(None, self.phone, ["12345"], body_id="378438", config={**self.config, "user": ""})
        self.assertFalse(ok)
        self.assertIn("نام کاربری", message)
        self.client.post.assert_not_awaited()
