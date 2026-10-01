"""اسموک‌تست قابلیت‌های جدید: کیف پول، کارمند، چت پشتیبانی، مدیریت کاربران، کمیسیون جدا."""
from __future__ import annotations

import io
import json
import sys

import httpx

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8001"
PASS = []
FAIL = []

# شماره‌های یکتا برای idempotent بودن تست روی دیتابیس مشترک
import time

UNIQ = str(int(time.time()))[-6:]
CUST_PHONE = "0935" + UNIQ
OP_PHONE = "0936" + UNIQ
STAFF_PHONE = "0937" + UNIQ
OWNER_PHONE = "0938" + UNIQ
DEL_PHONE = "0939" + UNIQ


def check(name: str, cond: bool, extra: str = ""):
    (PASS if cond else FAIL).append(name)
    print(("✅" if cond else "❌"), name, extra)


client = httpx.Client(timeout=20)


def login(phone: str) -> str:
    client.post(f"{BASE}/api/auth/request-otp", json={"phone": phone})
    r = client.post(f"{BASE}/api/auth/verify-otp", json={"phone": phone, "code": "12345", "full_name": ""})
    return r.json()["token"]


def H(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


# ---------- ورود ----------
admin_tok = login("09120000000")
cust_tok = login(CUST_PHONE)

r = client.get(f"{BASE}/api/auth/me", headers=H(admin_tok))
check("admin me", r.status_code == 200 and r.json()["role"] == "admin")

# ---------- کمیسیون جداگانه ----------
r = client.post(f"{BASE}/api/settings", headers=H(admin_tok), json={"key": "operator_commission_percent", "value": "10"})
r2 = client.post(f"{BASE}/api/settings", headers=H(admin_tok), json={"key": "institute_commission_percent", "value": "20"})
check("settings commission split saved", r.status_code == 200 and r2.status_code == 200)

# ---------- کیف پول: شارژ + تایید ادمین ----------
png = b"\x89PNG\r\n\x1a\n" + b"0" * 64
r = client.post(
    f"{BASE}/api/wallet/charges",
    headers=H(cust_tok),
    data={"amount": "1000000"},
    files={"file": ("receipt.png", io.BytesIO(png), "image/png")},
)
check("wallet charge request", r.status_code == 200 and r.json().get("status") == "pending", r.text[:80])
charge_id = r.json().get("chargeId")

r = client.get(f"{BASE}/api/wallet/charges/pending", headers=H(admin_tok))
check("admin pending charges", r.status_code == 200 and any(c["id"] == charge_id for c in r.json()))

r = client.post(f"{BASE}/api/wallet/charges/{charge_id}/review", headers=H(admin_tok), json={"approve": True})
check("admin approve charge", r.status_code == 200 and r.json()["status"] == "approved")

r = client.get(f"{BASE}/api/wallet", headers=H(cust_tok))
w = r.json()
check("customer balance = 1,000,000", w["balance"] == 1000000, str(w["balance"]))
check("customer wallet tx history", len(w["transactions"]) >= 1 and w["transactions"][0]["kind"] == "wallet_charge")

# ---------- سفارش: ایجاد → قبول → فاکتور با کمیسیون اپراتور ۱۰٪ → پرداخت از کیف پول ----------
# کاتالوگ: اگر خالی بود یک خدمت + زیرخدمت می‌سازیم
catalog = client.get(f"{BASE}/api/orders/service-catalog").json()
if not catalog:
    client.post(f"{BASE}/api/services/admin/types", headers=H(admin_tok), json={"name": f"خدمت تست {UNIQ}"})
    catalog = client.get(f"{BASE}/api/orders/service-catalog").json()
st_id = catalog[0]["id"]
if not catalog[0]["items"]:
    client.post(f"{BASE}/api/services/admin/items", headers=H(admin_tok), json={"serviceTypeId": st_id, "name": f"زیرخدمت تست {UNIQ}", "basePrice": 150000})
    catalog = client.get(f"{BASE}/api/orders/service-catalog").json()
si_id = catalog[0]["items"][0]["id"]

r = client.post(f"{BASE}/api/orders", headers=H(cust_tok), json={"serviceTypeId": st_id, "description": "تست کیف پول - درخواست خدمت"})
check("create order", r.status_code == 200, r.text[:80])
order_id = r.json()["id"]

# ثبت‌نام اپراتور واقعی (یا ورود اگر قبلاً ثبت شده)
op_phone = OP_PHONE
client.post(f"{BASE}/api/auth/request-otp", json={"phone": op_phone})
r = client.post(f"{BASE}/api/auth/verify-otp", json={"phone": op_phone, "code": "12345", "full_name": "اپراتور تست"})
op_tok0 = r.json()["token"]
files = {
    "ownershipDoc": ("own.png", io.BytesIO(png), "image/png"),
    "nationalCard": ("card.png", io.BytesIO(png), "image/png"),
    "technicalDocs": ("tech.png", io.BytesIO(png), "image/png"),
}
r = client.post(
    f"{BASE}/api/auth/register-operator",
    data={"otpToken": op_tok0, "fullName": "اپراتور تست", "nationalId": "1234567890",
          "address": "تهران", "postalCode": "1234567890", "instituteName": ""},
    files=files,
)
if r.status_code == 200:
    op_tok = r.json()["token"]
    op_id = client.get(f"{BASE}/api/auth/me", headers=H(op_tok)).json()["id"]
    client.post(f"{BASE}/api/admin/users/{op_id}/status", headers=H(admin_tok), json={"status": "active"})
else:
    op_tok = login(op_phone)  # از قبل اپراتور است
check("operator registered", bool(op_tok))

r = client.post(f"{BASE}/api/orders/{order_id}/accept", headers=H(op_tok), json={"accept": True})
check("operator accept", r.status_code == 200, r.text[:80])

r = client.post(
    f"{BASE}/api/orders/{order_id}/invoice",
    headers=H(op_tok),
    json={"items": [{"serviceItemId": si_id, "quantity": 1}], "note": ""},
)
inv = r.json()
check("invoice issued", r.status_code == 200 and inv.get("amount") == 150000, str(inv))
check("operator commission 10%", inv.get("commission") == 15000, str(inv.get("commission")))

r = client.post(f"{BASE}/api/orders/{order_id}/pay-from-wallet", headers=H(cust_tok))
check("pay from wallet", r.status_code == 200, r.text[:120])

r = client.get(f"{BASE}/api/wallet", headers=H(cust_tok))
check("balance after payment = 850,000", r.json()["balance"] == 850000, str(r.json()["balance"]))

r = client.get(f"{BASE}/api/orders/{order_id}", headers=H(cust_tok))
check("order paid", r.json()["status"] == "paid")

# تحویل + تکمیل → آزادسازی به کیف پول اپراتور
r = client.post(f"{BASE}/api/orders/{order_id}/deliver", headers=H(op_tok), json={})
check("deliver", r.status_code == 200)
r = client.post(f"{BASE}/api/orders/{order_id}/complete", headers=H(cust_tok), json={"rating": 5})
check("complete", r.status_code == 200, r.text[:80])

r = client.get(f"{BASE}/api/wallet", headers=H(op_tok))
ow = r.json()
check("operator wallet credit 135,000", ow["balance"] == 135000, str(ow["balance"]))

# تسویه اپراتور
r = client.patch(f"{BASE}/api/users/me", headers=H(op_tok), json={"sheba": "IR" + "0" * 24})
r = client.post(f"{BASE}/api/wallet/settlements", headers=H(op_tok), json={"amount": 100000})
check("settlement request", r.status_code == 200, r.text[:80])
sid = r.json().get("settlementId")
r = client.post(f"{BASE}/api/wallet/settlements/{sid}/review", headers=H(admin_tok), json={"approve": True})
check("settlement paid", r.status_code == 200 and r.json()["status"] == "paid")

# ---------- اکانت کارمند ----------
r = client.post(f"{BASE}/api/admin/staff", headers=H(admin_tok), json={
    "phone": STAFF_PHONE, "fullName": "پشتیبان آزمایشی", "role": "support",
    "permissions": {"support": True, "tickets": True, "complaints": False, "users": True},
})
check("create support staff", r.status_code == 200, r.text[:100])
staff_tok = login(STAFF_PHONE)
r = client.get(f"{BASE}/api/auth/me", headers=H(staff_tok))
perms = r.json().get("permissions", {})
check("staff role + permissions", r.json()["role"] == "support" and perms.get("support") is True and perms.get("complaints") is False)

r = client.post(f"{BASE}/api/admin/staff", headers=H(admin_tok), json={
    "phone": OWNER_PHONE, "fullName": "مالک دوم", "role": "admin",
})
check("create owner account", r.status_code == 200, r.text[:100])
owner_tok = login(OWNER_PHONE)
r = client.get(f"{BASE}/api/auth/me", headers=H(owner_tok))
check("owner role admin", r.json()["role"] == "admin")

r = client.get(f"{BASE}/api/admin/staff", headers=H(admin_tok))
check("staff list", r.status_code == 200 and len(r.json()) >= 3, str(len(r.json())))

# دسترسی‌ها: پشتیبان بدون services نباید نرخنامه ادمین را ببیند
r = client.get(f"{BASE}/api/services/admin/types", headers=H(staff_tok))
check("staff blocked without services perm", r.status_code == 403, str(r.status_code))
r = client.get(f"{BASE}/api/services/admin/types", headers=H(owner_tok))
check("owner can manage services", r.status_code == 200)

# ---------- چت پشتیبانی ----------
r = client.post(f"{BASE}/api/support/conversation/messages", headers=H(cust_tok), data={"body": "سلام، یک سوال دارم"})
check("customer sends support msg", r.status_code == 200, r.text[:80])

r = client.get(f"{BASE}/api/support/conversations", headers=H(staff_tok))
check("staff sees conversations", r.status_code == 200 and len(r.json()) >= 1)
conv_id = r.json()[0]["id"]

r = client.post(f"{BASE}/api/support/conversations/{conv_id}/messages", headers=H(staff_tok), data={"body": "بفرمایید، کمکتان می‌کنیم"})
check("staff reply", r.status_code == 200, r.text[:80])

r = client.get(f"{BASE}/api/support/conversation/messages", headers=H(cust_tok))
msgs = r.json()
check("customer sees reply", any("کمکتان" in (m["body"] or "") for m in msgs), str(len(msgs)))

# ---------- مدیریت کاربران ----------
r = client.get(f"{BASE}/api/admin/users?search={CUST_PHONE[:6]}", headers=H(admin_tok))
check("user search by phone", r.status_code == 200 and len(r.json()) >= 1)
r = client.get(f"{BASE}/api/admin/users?search=آزمایشی", headers=H(admin_tok))
check("user search by name", r.status_code == 200 and any(u["role"] == "support" for u in r.json()))

cust_id = client.get(f"{BASE}/api/auth/me", headers=H(cust_tok)).json()["id"]
r = client.get(f"{BASE}/api/admin/users/{cust_id}", headers=H(admin_tok))
d = r.json()
check("user detail full", r.status_code == 200 and d["phone"] == CUST_PHONE and d["walletBalance"] == 850000, str(d.get("walletBalance")))
check("user activity orders", len(d["activity"]["orders"]) >= 1)

r = client.patch(f"{BASE}/api/admin/users/{cust_id}", headers=H(admin_tok), json={"fullName": "مشتری ویرایش‌شده", "email": "edited@test.com"})
check("admin edit user", r.status_code == 200)

r = client.post(f"{BASE}/api/admin/users/{cust_id}/status", headers=H(admin_tok), json={"status": "suspended"})
check("suspend user", r.status_code == 200 and r.json()["status"] == "suspended")
r = client.post(f"{BASE}/api/admin/users/{cust_id}/status", headers=H(admin_tok), json={"status": "active"})
check("reactivate user", r.status_code == 200 and r.json()["status"] == "active")

r = client.post(f"{BASE}/api/admin/staff", headers=H(admin_tok), json={"phone": DEL_PHONE, "fullName": "کارمند حذفی", "role": "support"})
del_id = r.json()["userId"]
r = client.delete(f"{BASE}/api/admin/users/{del_id}", headers=H(admin_tok))
check("delete user", r.status_code == 200)

r = client.delete(f"{BASE}/api/admin/users/{cust_id}", headers=H(admin_tok))
check("delete blocked? no - customer deletable", r.status_code == 200)
# برای ادامه تست دوباره می‌سازیم (شماره موجود -> ورود همان)
r = client.delete(f"{BASE}/api/admin/users/{client.get(f'{BASE}/api/auth/me', headers=H(admin_tok)).json()['id']}", headers=H(admin_tok))
check("admin delete blocked", r.status_code == 400)

# ---------- چک نهایی ----------
print("\n" + "=" * 50)
print(f"PASS: {len(PASS)}  FAIL: {len(FAIL)}")
if FAIL:
    print("FAILED:", FAIL)
    sys.exit(1)
