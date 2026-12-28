"""Real FastAPI + PostgreSQL + Redis flow; only the external SMS provider is mocked.

Run only against the disposable QA Compose project. No production database is touched.
"""
import asyncio
import json
import os
import unittest
from unittest.mock import patch
from urllib.parse import urlparse, parse_qs


@unittest.skipUnless(os.environ.get("AFAGH_QA_INTEGRATION") == "1", "Requires isolated QA Compose stack")
class SetupIntegration(unittest.IsolatedAsyncioTestCase):
    async def test_complete_real_mode_setup_and_password_and_otp_login(self):
        database = urlparse(os.environ["DATABASE_URL"])
        self.assertEqual((database.hostname, database.path), ("postgres", "/afagh_qa"))
        self.assertEqual(urlparse(os.environ["REDIS_URL"]).hostname, "redis")

        import httpx
        from app.main import core_app
        from app.database import AsyncSessionLocal, engine, Base
        from app.core.migrations import run_column_migrations
        from sqlalchemy import text
        from app.models.settings import SystemSetting
        from app.core.setting_secrets import decrypt_setting
        from app.services import sms
        from app.services.seed import seed_defaults
        from app.services.cache import security_cache as cache
        from app.auth_protocol import make_challenge
        from app.setup_protocol import owner_password_version
        from app.config import settings
        from jose import jwt

        fake_key = "qa-rest+credential/="
        phone = "09000000001"
        password = "QA-owner-password"
        origin = {"Origin": "http://localhost:3000"}
        sent_codes = []

        def provider(request):
            if "/send/shared/" in str(request.url):
                return httpx.Response(401, json={"status": "کلید کنسول معتبر نیست"})
            self.assertEqual(request.method, "POST")
            payload = parse_qs(request.content.decode())
            if str(request.url) == sms.MELIPAYAMAK_CREDIT:
                self.assertEqual(payload["UserName"], ["qa-webservice-user"])
                self.assertEqual(payload["PassWord"], [fake_key])
                return httpx.Response(200, json={"Value": "500", "RetStatus": 1, "StrRetStatus": "Ok"})
            if payload.get("password") != [fake_key]:
                return httpx.Response(200, json={"Value": "-110", "RetStatus": 35, "StrRetStatus": "InvalidData"})
            self.assertEqual(payload["username"], ["qa-webservice-user"])
            self.assertEqual(str(request.url), sms.MELIPAYAMAK_PATTERN)
            self.assertEqual(payload["bodyId"], ["378438"])
            self.assertEqual(payload["to"], [phone])
            sent_codes.append(payload["text"][0])
            return httpx.Response(200, json={"Value": "123456789012345678", "RetStatus": 1, "StrRetStatus": "Ok"})

        real_client = httpx.AsyncClient
        body = {
            "phone": phone, "firstName": "QA", "lastName": "Owner",
            "smsApiMode": "legacy", "smsUser": "qa-webservice-user", "smsApiKey": fake_key, "otpBodyId": "378438",
            "testMode": False, "password": password,
        }
        # Reproduce the old schema only in the disposable, explicitly guarded QA database.
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
            user_count = await conn.scalar(text("SELECT COUNT(*) FROM users"))
            self.assertEqual(user_count, 0, "Refusing migration QA on non-empty database")
            await conn.execute(text("ALTER TABLE users DROP COLUMN IF EXISTS password_hash"))
        async with core_app.router.lifespan_context(core_app):
            await run_column_migrations()
            async with AsyncSessionLocal() as db:
                exists = await db.scalar(text("SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='users' AND column_name='password_hash')"))
                self.assertTrue(exists)
            async with real_client(transport=httpx.ASGITransport(app=core_app), base_url="http://localhost:3000", headers=origin) as client:
                with patch.object(sms.httpx, "AsyncClient", side_effect=lambda **kw: real_client(
                    transport=httpx.MockTransport(provider), **kw
                )):
                    status = await client.get("/api/setup/status")
                    self.assertTrue(status.json()["setupRequired"], "QA requires a fresh database")
                    self.assertTrue(status.json()["production"])
                    self.assertTrue(status.json()["setupAccessAllowed"])
                    self.assertNotIn("setupTokenRequired", status.json())
                    self.assertIn("no-store", status.headers["Cache-Control"])
                    self.assertFalse(status.json()["testModeAllowed"])
                    self.assertNotIn(settings.SETUP_OWNER_PASSWORD_HASH.get_secret_value(), status.text)
                    self.assertNotIn(password, status.text)
                    # No owner password means no SMS, even with fabricated legacy headers/IP.
                    spoofed = {"X-Setup-Proxy-Secret": "fake", "X-Setup-Token": "fake", "X-Forwarded-For": "127.0.0.1"}
                    missing = {key: value for key, value in body.items() if key != "password"}
                    self.assertEqual((await client.post("/api/setup/request-otp", json=missing, headers=spoofed)).status_code, 403)
                    self.assertEqual((await client.post("/api/setup/request-otp", json={**body, "password": "wrong-owner-password"}, headers=spoofed)).status_code, 403)
                    self.assertEqual((await client.post("/api/setup/complete", json={"phone": phone, "code": "12345", "firstName": "QA", "lastName": "Owner", "password": "wrong-owner-password"}, headers=spoofed)).status_code, 403)
                    self.assertEqual(len(sent_codes), 0)
                    self.assertEqual((await client.post("/api/setup/request-otp", json={**body, "testMode": True})).status_code, 403)

                    invalid_origin = await client.post("/api/setup/request-otp", json=body, headers={"Origin": "https://untrusted.invalid"})
                    self.assertEqual(invalid_origin.status_code, 403)
                    malformed_origin = await client.post("/api/setup/request-otp", json=body, headers={"Origin": "https://afaghapp.ir:bad"})
                    self.assertEqual(malformed_origin.status_code, 403)
                    wrong_transport = await client.post("/api/setup/request-otp", json={**body, "smsApiMode": "console", "smsApiKey": "wrong-console-key"})
                    self.assertEqual(wrong_transport.status_code, 502)
                    self.assertIn("REST", wrong_transport.json()["detail"])
                    bad = await client.post("/api/setup/request-otp", json={**body, "smsApiKey": "invalid-key"})
                    self.assertEqual(bad.status_code, 502)
                    async with AsyncSessionLocal() as db:
                        row = await db.get(SystemSetting, "melipayamak_api_key")
                        self.assertFalse(row.value if row else None, "Rejected key must not be persisted")

                    good = await client.post("/api/setup/request-otp", json=body, headers={"X-Forwarded-For": "198.51.100.10"})
                    self.assertEqual(good.status_code, 200, good.text)
                    self.assertNotIn("devCode", good.json())
                    self.assertEqual(len(sent_codes), 1)
                    self.assertEqual((await client.post("/api/setup/request-otp", json=body)).status_code, 429)

                    complete = {"phone": phone, "firstName": "QA", "lastName": "Owner", "password": password}
                    # A synthetic independent challenge verifies attempt limiting
                    # against real Redis without sending another SMS.
                    other_phone = "09000000002"
                    await cache.set(f"setup-challenge-v3:{other_phone}", make_challenge(settings.JWT_SECRET, "setup", other_phone, "12345", config={}, owner_version=owner_password_version(settings.SETUP_OWNER_PASSWORD_HASH.get_secret_value())), ttl=120)
                    for invalid_code in ("²²²²²", "00000", "00000", "00000", "00000"):
                        result = await client.post("/api/setup/complete", json={**complete, "phone": other_phone, "code": invalid_code})
                        self.assertEqual(result.status_code, 400)
                    blocked = await client.post("/api/setup/complete", json={**complete, "phone": other_phone, "code": "12345"})
                    self.assertEqual(blocked.status_code, 429)
                    self.assertEqual((await client.post("/api/setup/complete", json={**complete, "code": "00000"})).status_code, 400)
                    done = await client.post("/api/setup/complete", json={**complete, "code": sent_codes[-1]}, headers={"X-Forwarded-For": "203.0.113.12"})
                    self.assertEqual(done.status_code, 200, done.text)
                    self.assertFalse((await client.get("/api/setup/status")).json()["setupRequired"])
                    self.assertEqual((await client.post("/api/setup/complete", json={**complete, "code": sent_codes[-1]})).status_code, 409)

                    async with AsyncSessionLocal() as db:
                        row = await db.get(SystemSetting, "melipayamak_api_key")
                        self.assertTrue(row.value.startswith("enc:v1:"))
                        self.assertNotIn(fake_key, row.value)
                        self.assertEqual(decrypt_setting("melipayamak_api_key", row.value), fake_key)

                    # Older installations with an existing administrator but no
                    # setup marker must not reopen setup after an upgrade.
                    async with AsyncSessionLocal() as db:
                        marker = await db.get(SystemSetting, "first_run_setup_complete")
                        await db.delete(marker)
                        await db.commit()
                        await seed_defaults(db)
                    self.assertFalse((await client.get("/api/setup/status")).json()["setupRequired"])

                    login = await client.post("/api/auth/login-password", json={"phone": phone, "password": password})
                    self.assertEqual(login.status_code, 200, login.text)
                    self.assertEqual(login.json()["user"]["role"], "admin")
                    self.assertEqual((await client.post("/api/auth/login-password", json={"phone": phone, "password": "Wrong"})).status_code, 400)

                    headers = {"Authorization": f"Bearer {login.json()['token']}"}
                    self.assertEqual((await client.get("/api/auth/me", headers=headers)).status_code, 200)
                    private = await client.get("/api/settings/all", headers=headers)
                    self.assertEqual(private.status_code, 200)
                    self.assertEqual(private.json()["melipayamak_api_key"]["value"], "")
                    decoded = jwt.decode(login.json()["token"], settings.JWT_SECRET, algorithms=[settings.JWT_ALGORITHM])
                    self.assertGreater(decoded["exp"], decoded["iat"])
                    old = jwt.encode({"sub": decoded["sub"]}, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)
                    self.assertEqual((await client.get("/api/auth/me", headers={"Authorization": f"Bearer {old}"})).status_code, 401)
                    self.assertEqual((await client.post("/api/settings", headers=headers, json={"key": "sms_debug_mode", "value": "true"})).status_code, 403)
                    self.assertEqual((await client.post("/api/settings", headers=headers, json={"key": "first_run_setup_complete", "value": "false"})).status_code, 403)
                    invalid_batch = await client.post("/api/settings/sms/melipayamak/config", headers=headers, json={"values": {"melipayamak_otp_body_id": "123456", "sms_otp_resend_minutes": "0"}})
                    self.assertEqual(invalid_batch.status_code, 400)
                    unchanged = await client.get("/api/settings/all", headers=headers)
                    self.assertEqual(unchanged.json()["melipayamak_otp_body_id"]["value"], "378438")
                    batch = await client.post("/api/settings/sms/melipayamak/config", headers=headers, json={"values": {"melipayamak_api_mode": "legacy", "melipayamak_api_key": "", "melipayamak_enabled": "true"}})
                    self.assertEqual(batch.status_code, 200, batch.text)
                    self.assertTrue(batch.json()["kept"])
                    refused_switch = await client.post("/api/settings/sms/melipayamak/config", headers=headers, json={"values": {"melipayamak_api_mode": "console", "melipayamak_api_key": ""}})
                    self.assertEqual(refused_switch.status_code, 400)
                    self.assertTrue(private.json()["melipayamak_api_key"]["hasValue"])
                    credit = await client.get("/api/settings/sms/melipayamak/credit", headers=headers)
                    self.assertEqual(credit.status_code, 200)
                    self.assertEqual(credit.json()["credit"], 500)

                    with patch.object(sms, "_generate_otp", return_value="12345"):
                        otp = await client.post("/api/auth/request-otp", json={"phone": phone})
                    self.assertEqual(otp.status_code, 200, otp.text)
                    self.assertNotIn("devCode", otp.json(), "Real OTP must never be returned")
                    self.assertEqual(sent_codes[-1], "12345")
                    parallel = await asyncio.gather(*[client.post("/api/auth/verify-otp", json={"phone": phone, "code": sent_codes[-1]}) for _ in range(2)])
                    self.assertEqual(sorted(response.status_code for response in parallel), [200, 400])
                    verified = next(response for response in parallel if response.status_code == 200)
                    self.assertEqual(verified.json()["user"]["role"], "admin")
                    replay = await client.post("/api/auth/verify-otp", json={"phone": phone, "code": sent_codes[-1]})
                    self.assertEqual(replay.status_code, 400)
