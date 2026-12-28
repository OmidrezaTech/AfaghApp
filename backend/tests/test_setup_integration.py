"""Real FastAPI + PostgreSQL + Redis flow; only the external SMS provider is mocked.

Run only against the disposable QA Compose project. No production database is touched.
"""
import json
import os
import unittest
from unittest.mock import patch
from urllib.parse import urlparse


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
        from app.services.cache import cache

        fake_key = "qa-console-credential"
        phone = "09000000001"
        password = "QA-owner-password"
        origin = {"Origin": "http://localhost:3000"}
        sent_codes = []

        def provider(request):
            if request.method == "GET" and "/receive/credit/" in str(request.url):
                return httpx.Response(200, json={"amount": 500, "status": ""})
            if not str(request.url).endswith("/" + fake_key):
                return httpx.Response(400, json={"status": "Invalid console credential"})
            self.assertEqual(request.method, "POST")
            self.assertIn("/send/shared/", str(request.url))
            payload = json.loads(request.content)
            self.assertEqual(payload["bodyId"], 378438)
            self.assertEqual(payload["to"], phone)
            sent_codes.append(payload["args"][0])
            return httpx.Response(200, json={"recId": "123456789012345678", "status": ""})

        real_client = httpx.AsyncClient
        body = {
            "phone": phone, "firstName": "QA", "lastName": "Owner",
            "smsApiMode": "console", "smsApiKey": fake_key, "otpBodyId": "378438",
            "testMode": False,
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

                    invalid_origin = await client.post("/api/setup/request-otp", json=body, headers={"Origin": "https://untrusted.invalid"})
                    self.assertEqual(invalid_origin.status_code, 403)
                    malformed_origin = await client.post("/api/setup/request-otp", json=body, headers={"Origin": "https://afaghapp.ir:bad"})
                    self.assertEqual(malformed_origin.status_code, 403)
                    bad = await client.post("/api/setup/request-otp", json={**body, "smsApiKey": "invalid-key"})
                    self.assertEqual(bad.status_code, 502)
                    async with AsyncSessionLocal() as db:
                        row = await db.get(SystemSetting, "melipayamak_api_key")
                        self.assertFalse(row.value if row else None, "Rejected key must not be persisted")

                    good = await client.post("/api/setup/request-otp", json=body)
                    self.assertEqual(good.status_code, 200, good.text)
                    self.assertNotIn("devCode", good.json())
                    self.assertEqual(len(sent_codes), 1)
                    self.assertEqual((await client.post("/api/setup/request-otp", json=body)).status_code, 429)

                    complete = {"phone": phone, "firstName": "QA", "lastName": "Owner", "password": password}
                    # A synthetic independent challenge verifies attempt limiting
                    # against real Redis without sending another SMS.
                    other_phone = "09000000002"
                    await cache.set(f"setup-challenge:{other_phone}", json.dumps({"code": "12345", "nonce": "qa-limit", "config": {}}), ttl=120)
                    for invalid_code in ("²²²²²", "00000", "00000", "00000", "00000"):
                        result = await client.post("/api/setup/complete", json={**complete, "phone": other_phone, "code": invalid_code})
                        self.assertEqual(result.status_code, 400)
                    blocked = await client.post("/api/setup/complete", json={**complete, "phone": other_phone, "code": "12345"})
                    self.assertEqual(blocked.status_code, 429)
                    self.assertEqual((await client.post("/api/setup/complete", json={**complete, "code": "00000"})).status_code, 400)
                    done = await client.post("/api/setup/complete", json={**complete, "code": sent_codes[-1]})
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
                    self.assertTrue(private.json()["melipayamak_api_key"]["hasValue"])
                    credit = await client.get("/api/settings/sms/melipayamak/credit", headers=headers)
                    self.assertEqual(credit.status_code, 200)
                    self.assertEqual(credit.json()["credit"], 500)

                    with patch.object(sms, "_generate_otp", return_value="12345"):
                        otp = await client.post("/api/auth/request-otp", json={"phone": phone})
                    self.assertEqual(otp.status_code, 200, otp.text)
                    self.assertNotIn("devCode", otp.json(), "Real OTP must never be returned")
                    self.assertEqual(sent_codes[-1], "12345")
                    verified = await client.post("/api/auth/verify-otp", json={"phone": phone, "code": sent_codes[-1]})
                    self.assertEqual(verified.status_code, 200, verified.text)
                    self.assertEqual(verified.json()["user"]["role"], "admin")
                    replay = await client.post("/api/auth/verify-otp", json={"phone": phone, "code": sent_codes[-1]})
                    self.assertEqual(replay.status_code, 400)
