"""Use the current repository's FastAPI app with a disposable SQLite database."""

import asyncio
import base64
from concurrent.futures import ThreadPoolExecutor
import json
import logging
import os
from pathlib import Path
import secrets
import sys
import tempfile
from unittest.mock import patch
from uuid import uuid4


def verify(repo: Path) -> None:
    backend = repo.resolve() / "backend"
    if not (backend / "app" / "main.py").is_file():
        raise SystemExit("Pass the AfaghApp repository root.")
    sys.path.insert(0, str(backend))
    sys.dont_write_bytecode = True
    with tempfile.TemporaryDirectory(prefix="afagh-test-") as directory:
        original_dir = Path.cwd()
        temp = Path(directory).resolve()
        os.chdir(temp)
        try:
            os.environ.update({
                "DATABASE_URL": "sqlite+aiosqlite:///" + (temp / "test.sqlite3").as_posix(),
                "REDIS_URL": "redis://127.0.0.1:1/0",
                "JWT_SECRET": secrets.token_hex(32),
                "SMS_PROVIDER": "mock",
                "SMS_API_KEY": "",
                "MELIPAYAMAK_ENABLED": "false",
                "DEBUG": "false",
                "LOG_DIR": str(temp / "logs"),
                "UPLOAD_DIR": str(temp / "uploads"),
                "MAX_UPLOAD_SIZE_MB": "1",
            })
            run_contract(temp)
        finally:
            logging.shutdown()
            os.chdir(original_dir)


def run_contract(temp: Path) -> None:
    from fastapi.testclient import TestClient
    from app.database import AsyncSessionLocal, engine
    from app.main import app
    from app.models.settings import SystemSetting
    from app.models.user import AccountStatus, Institute, User, UserRole
    from app.services.cache import cache

    async def idle_worker():
        await asyncio.Event().wait()

    async def add_roles():
        async with AsyncSessionLocal() as db:
            debug_otp = await db.get(SystemSetting, "sms_debug_mode")
            if debug_otp is None:
                db.add(SystemSetting(key="sms_debug_mode", value="true"))
            else:
                debug_otp.value = "true"
            manager = User(phone="09100004005", full_name="Mobile Contract Manager",
                           role=UserRole.INSTITUTE_MANAGER, status=AccountStatus.ACTIVE)
            db.add_all([
                User(phone="09100004002", full_name="Mobile Contract Operator", role=UserRole.OPERATOR,
                     status=AccountStatus.ACTIVE, national_id="0000000022", sheba="IR000000000000000000000022",
                     is_online=True),
                User(phone="09100004003", full_name="Mobile Contract Staff", role=UserRole.SUPPORT,
                     status=AccountStatus.ACTIVE, permissions_json='{"chats":true}'),
                User(phone="09100004004", full_name="Mobile Contract Owner", role=UserRole.ADMIN,
                     status=AccountStatus.ACTIVE),
                manager,
            ])
            await db.flush()
            institute = Institute(name="Mobile Contract Institute", manager_id=manager.id,
                                  status=AccountStatus.ACTIVE)
            db.add(institute)
            await db.flush()
            manager.institute_id = institute.id
            await db.commit()

    with patch("app.main.worker_loop", idle_worker), patch.object(cache, "_redis", None), TestClient(app) as client:
        def otp(phone: str, role: str):
            send = client.post("/api/auth/request-otp", json={"phone": phone})
            assert send.status_code == 200 and send.json()["resendAfter"] > 0, send.status_code
            resent = client.post("/api/auth/request-otp", json={"phone": phone})
            assert resent.status_code == 429 and 0 < int(resent.headers["Retry-After"]) <= send.json()["resendAfter"]
            check = client.post("/api/auth/verify-otp", json={"phone": phone, "code": send.json()["devCode"]})
            assert check.status_code == 200, check.status_code
            header = {"Authorization": "Bearer " + check.json()["token"]}
            identity = client.get("/api/auth/me", headers=header)
            assert identity.status_code == 200 and identity.json()["role"] == role
            return header

        assert client.get("/api/auth/me").status_code == 401
        assert client.portal is not None
        try:
            client.portal.call(add_roles)
            customer = otp("09100004001", "customer")
            operator = otp("09100004002", "operator")
            staff = otp("09100004003", "support")
            owner = otp("09100004004", "admin")
            manager = otp("09100004005", "institute_manager")
            for path in ("/api/content/site", "/api/content/services", "/api/content/announcements", "/api/blog", "/api/blog/categories"):
                assert client.get(path).status_code == 200, path
            public = client.get("/api/content/services").json()
            category = next(row for row in public if row["items"])
            selected = category["items"][0]
            assert {"id", "name", "slug", "description", "price", "coverImage"} <= selected.keys()
            detail = client.get("/api/content/services/" + category["slug"])
            assert detail.status_code == 200 and selected in detail.json()["items"]
            assert client.get("/api/admin/dashboard", headers=staff).status_code == 403
            assert client.get("/api/support/requests", headers=staff).status_code == 200
            assert client.get("/api/admin/dashboard", headers=owner).status_code == 200
            office_lists = (
                "/api/admin/orders", "/api/admin/conversations", "/api/admin/users", "/api/admin/staff",
                "/api/admin/institutes", "/api/wallet/charges/pending", "/api/wallet/settlements/pending",
                "/api/deposit-cards/admin/all", "/api/services/admin/types", "/api/admin/arbitration",
                "/api/support/complaints", "/api/admin/blog", "/api/admin/blog/categories", "/api/admin/announcements",
            )
            for office_path in office_lists:
                listing = client.get(office_path, headers=owner)
                assert listing.status_code == 200, (office_path, listing.status_code)
                assert isinstance(listing.json(), list), office_path
            assert isinstance(client.get("/api/settings/all", headers=owner).json(), dict)
            assert client.get("/api/admin/users", headers=staff).status_code == 403
            assert client.get("/api/wallet/charges/pending", headers=staff).status_code == 403
            assert client.get("/api/users/team", headers=manager).status_code == 200
            assert client.get("/api/orders/institute", headers=manager).status_code == 200
            assert client.get("/api/users/team", headers=operator).status_code == 403
            def socket_auth(auth: dict, prefix: str):
                socket_path = "/socket.io/?EIO=4&transport=polling"
                handshake = client.get(socket_path)
                assert handshake.status_code == 200 and handshake.text.startswith("0")
                path = socket_path + "&sid=" + json.loads(handshake.text[1:])["sid"]
                result = client.post(path, content="40" + json.dumps(auth), headers={"Content-Type": "text/plain"})
                assert result.status_code == 200
                assert client.get(path).text.startswith(prefix)
                assert client.post(path, content="1", headers={"Content-Type": "text/plain"}).status_code == 200

            socket_auth({}, "44")
            socket_auth({"token": operator["Authorization"].removeprefix("Bearer ")}, "40")
            assert client.post("/api/orders", headers=customer, json={}).status_code == 403
            profile = client.patch("/api/users/me", headers=customer, json={"fullName": "Mobile Contract Customer", "nationalId": "0000000011"})
            assert profile.status_code == 200, profile.status_code
            catalog = client.get("/api/orders/service-catalog").json()
            service = next(row for row in catalog if row["id"] == category["id"])
            assert next(row for row in service["items"] if row["id"] == selected["id"])["basePrice"] == selected["price"]
            assert client.get("/api/mobile/outbox").status_code == 401
            assert client.get("/api/mobile/outbox", headers=customer).json() == {"version": 1}
            outbox_headers = {**customer, "Idempotency-Key": str(uuid4())}
            mobile_order_path = "/api/mobile/outbox/orders"
            payload = {"serviceTypeId": service["id"], "description": "خدمت انتخابی: " + selected["name"]}
            failed = client.post(mobile_order_path, json={**payload, "serviceTypeId": 999999999}, headers=outbox_headers)
            assert failed.status_code == 400
            first = client.post(mobile_order_path, json=payload, headers=outbox_headers)
            replay = client.post(mobile_order_path, json=payload, headers=outbox_headers)
            assert first.status_code == 201 and replay.status_code == 200 and first.json() == replay.json()
            assert first.json()["operationId"] == outbox_headers["Idempotency-Key"]
            assert client.post(mobile_order_path, json={**payload, "description": "different"}, headers=outbox_headers).status_code == 409
            assert sum(row["description"] == payload["description"] for row in client.get("/api/orders/mine", headers=customer).json()) == 1
            concurrent_headers = {**customer, "Idempotency-Key": str(uuid4())}
            concurrent_payload = {**payload, "description": "Concurrent mobile retry"}
            with ThreadPoolExecutor(max_workers=2) as pool:
                concurrent = list(pool.map(lambda _: client.post(mobile_order_path, json=concurrent_payload, headers=concurrent_headers), range(2)))
            assert sorted(value.status_code for value in concurrent) == [200, 201]
            assert concurrent[0].json() == concurrent[1].json()
            legacy_order = client.post("/api/orders", headers=customer, json={"serviceTypeId": service["id"], "description": "Android contract"})
            assert legacy_order.status_code == 200, legacy_order.status_code
            order_id = first.json()["entityId"]
            path = f"/api/orders/{order_id}"
            details = client.get(path, headers=customer).json()
            assert details["id"] == order_id and details["serviceTypeId"] == category["id"]
            assert details["description"] == payload["description"] and details["status"] == "created"
            assert client.post(path + "/accept", headers=customer, json={"accept": True}).status_code == 403
            accepted = client.post(path + "/accept", headers=operator, json={"accept": True})
            assert accepted.status_code == 200, accepted.status_code
            message = client.post(path + "/chat", headers=customer, data={"body": "Android text"})
            assert message.status_code == 200, message.status_code
            outbox_headers = {**customer, "Idempotency-Key": str(uuid4())}
            mobile_chat_path = f"/api/mobile/outbox/orders/{order_id}/messages"
            text = {"body": "Queued offline message"}
            assert client.post(mobile_chat_path, json=text, headers={**staff, "Idempotency-Key": str(uuid4())}).status_code == 403
            first = client.post(mobile_chat_path, json=text, headers=outbox_headers)
            replay = client.post(mobile_chat_path, json=text, headers=outbox_headers)
            assert first.status_code == 201 and replay.status_code == 200 and first.json() == replay.json()
            messages = client.get(path + "/chat", headers=operator)
            assert messages.status_code == 200 and any(row["id"] == message.json()["id"] for row in messages.json())
            assert sum(row["body"] == text["body"] for row in messages.json()) == 1
            item = next(row for row in service["items"] if row["id"] == selected["id"])
            invoice = client.post(path + "/invoice", headers=operator, json={"items": [{"serviceItemId": item["id"], "quantity": 1}]})
            assert invoice.status_code == 200, invoice.status_code
            assert client.get(path + "/invoice", headers=customer).status_code == 200
            assert client.post(path + "/pay-from-wallet", headers=customer).status_code == 400
            assert client.get("/api/wallet", headers=customer).json()["balance"] == 0
            customer_id = client.get("/api/auth/me", headers=customer).json()["id"]
            invoice_total = client.get(path + "/invoice", headers=customer).json()["amount"]
            credited = client.post("/api/wallet/charges/manual", headers=owner,
                                   json={"userId": customer_id, "amount": invoice_total})
            assert credited.status_code == 200, credited.status_code
            paid = client.post(path + "/pay-from-wallet", headers=customer)
            assert paid.status_code == 200 and paid.json()["remainingBalance"] == 0, paid.status_code
            assert client.post(path + "/pay-from-wallet", headers=customer).status_code == 400
            delivered = client.post(path + "/deliver", headers=operator, json={})
            assert delivered.status_code == 200, delivered.status_code
            assert client.post(path + "/complete", headers=customer, json={}).status_code == 200
            assert client.get(path, headers=customer).json()["status"] == "completed"
            assert client.post(mobile_chat_path, json=text, headers=outbox_headers).status_code == 200
            assert client.post(mobile_chat_path, json=text, headers={**customer, "Idempotency-Key": str(uuid4())}).status_code == 409
            ticket = client.post("/api/support/requests", headers=customer, json={"title": "Android contract", "body": "Test"})
            assert ticket.status_code == 201, ticket.status_code
            assert client.get("/api/support/requests", headers=staff).status_code == 200
            vault = client.post("/api/vault", headers=customer, json={"label": "Mobile contract", "value": "Test"})
            assert vault.status_code == 200, vault.status_code
            assert any(row["id"] == vault.json()["id"] for row in client.get("/api/vault", headers=customer).json()["items"])
            png = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aBrsAAAAASUVORK5CYII=")
            oversized = client.post(
                "/api/wallet/charges",
                headers=customer,
                data={"amount": 1000},
                files={"file": ("oversized.png", png.ljust(1024 * 1024 + 1, b"\x00"), "image/png")},
            )
            assert oversized.status_code == 400
            assert not list((temp / "uploads" / "charges" / str(customer_id)).iterdir())
            charge = client.post("/api/wallet/charges", headers=customer, data={"amount": 1000}, files={"file": ("sample.png", png, "image/png")})
            assert charge.status_code == 200
            charge_id = charge.json()["chargeId"]
            protected = f"/api/mobile/files/wallet/charges/{charge_id}"
            assert client.get(protected).status_code == 401
            assert client.get(protected, headers=staff).status_code == 403
            receipt = client.get(protected, headers=owner)
            assert receipt.status_code == 200 and receipt.content == png and receipt.headers["Cache-Control"] == "private, no-store"
            def approve_charge():
                path = f"/api/wallet/charges/{charge_id}/review"
                return client.post(path, headers=owner, json={"approve": True}).status_code

            if engine.dialect.name == "postgresql":
                with ThreadPoolExecutor(max_workers=2) as pool:
                    reviews = [pool.submit(approve_charge), pool.submit(approve_charge)]
                    assert sorted(review.result() for review in reviews) == [200, 400]
            else:
                assert approve_charge() == 200
                assert approve_charge() == 400
            assert client.get("/api/wallet", headers=customer).json()["balance"] == 1000
        finally:
            client.portal.call(engine.dispose)
    print(f"FastAPI contract checks passed ({engine.dialect.name}; no external SMS or payment).")


if __name__ == "__main__":
    verify(Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[2])
