// Browser regression for atomic settings saves. Every API write is synthetic.
const assert = require("node:assert/strict");
const { chromium } = require(process.env.PLAYWRIGHT_PATH || "playwright");
const { fixture, user } = require("./ui-review.cjs");
const base = process.env.UI_REVIEW_BASE_URL || "http://127.0.0.1:3101";

async function main() {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const context = await browser.newContext();
    const admin = { ...user, role: "admin" };
    await context.addInitScript((current) => {
      localStorage.setItem("afagh-auth", JSON.stringify({ state: { token: "ui-review", user: current }, version: 0 }));
      localStorage.setItem("afagh_token", "ui-review");
    }, admin);
    const writes = [];
    await context.route("**/socket.io/**", route => route.abort());
    await context.route("**/api/**", async route => {
      const request = route.request();
      const p = new URL(request.url()).pathname;
      if (request.method() === "POST") {
        writes.push({ p, body: request.postDataJSON() });
        return route.fulfill({ json: { ok: true, debugModeDisabled: true } });
      }
      if (p === "/api/settings/all") {
        const values = {
          melipayamak_api_mode: "console", melipayamak_api_key: "", melipayamak_user: "",
          melipayamak_sender: "", melipayamak_otp_body_id: "378438", melipayamak_job_body_id: "",
          sms_otp_resend_minutes: "3", sms_new_job_alert: "false",
          sms_new_job_interval_minutes: "60", sms_new_job_min_count: "1",
          sms_new_job_start_time: "08:00", sms_new_job_end_time: "22:00", melipayamak_enabled: "true",
        };
        return route.fulfill({ json: Object.fromEntries(Object.entries(values).map(([k, value]) => [k, {
          value, label: k, isSecret: k === "melipayamak_api_key", hasValue: false,
        }])) });
      }
      if (p === "/api/settings/sms/melipayamak/status") return route.fulfill({ json: { debugMode: false } });
      return route.fulfill({ json: fixture(request.url(), admin) });
    });
    const page = await context.newPage();
    await page.goto(base + "/admin/settings", { waitUntil: "domcontentloaded" });
    const key = page.getByLabel(/API Key ملی‌پیامک/);
    await key.fill("synthetic-console-key");
    const save = page.getByRole("button", { name: /ذخیره همه تنظیمات پیامک/ });
    await save.click();
    await page.getByText("تنظیمات پیامک ذخیره شد ✓").waitFor();
    assert.equal(writes.length, 1);
    assert.equal(writes[0].p, "/api/settings/sms/melipayamak/config");
    assert.equal(Object.keys(writes[0].body.values).length, 13);
    assert.equal(writes[0].body.values.melipayamak_api_key, "synthetic-console-key");
    assert.equal(await key.inputValue(), "");
    assert.equal(await key.getAttribute("type"), "password");
    await Promise.all([page.waitForResponse(response => response.url().endsWith("/api/settings/sms/melipayamak/config")), save.click()]);
    assert.equal(writes.length, 2);
    assert.equal(writes[1].body.values.melipayamak_api_key, "");
    console.log("PASS: atomic 13-setting request and cleared credential preserved on subsequent save");
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
