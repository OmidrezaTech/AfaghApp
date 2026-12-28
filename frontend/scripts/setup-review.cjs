// Local browser regression with synthetic API replies; never contacts an SMS provider.
const assert = require("node:assert/strict");
const { chromium } = require(process.env.PLAYWRIGHT_PATH || "playwright");
const { fixture } = require("./ui-review.cjs");
const base = process.env.UI_REVIEW_BASE_URL || "http://127.0.0.1:3101";

async function main() {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    let requestCount = 0;
    await page.route("**/api/**", async (route) => {
      const pathname = new URL(route.request().url()).pathname;
      const respond = (json, status = 200) => route.fulfill({ status, json });
      if (pathname === "/api/setup/status") return respond({ setupRequired: true });
      if (pathname === "/api/setup/request-otp") {
        const body = route.request().postDataJSON();
        requestCount++;
        if (requestCount === 3) {
          assert.equal(body.testMode, true);
          return respond({ ok: true, resendAfter: 180, testMode: true, devCode: "12345" });
        }
        if (requestCount === 4) {
          assert.equal(body.testMode, false);
          return route.fulfill({ status: 429, json: { detail: "صبر کنید" }, headers: { "Retry-After": "120" } });
        }
        assert.equal(body.smsApiMode, "console");
        assert.equal(body.smsUser, "");
        assert.equal(body.testMode, false);
        assert.equal(body.smsApiKey, "qa-console-key");
        assert.equal(body.otpBodyId, "378438");
        assert.equal(body.phone, "09000000001");
        if (requestCount === 1) return respond({ detail: "کلید رد شد" }, 502);
        return respond({ ok: true, resendAfter: 180, testMode: false });
      }
      if (pathname === "/api/setup/complete") {
        const body = route.request().postDataJSON();
        assert.equal(body.code, "12345");
        assert.equal(body.password, "QA-password");
        assert.equal("smsApiKey" in body, false);
        return respond({ ok: true });
      }
      return respond(fixture(route.request().url()));
    });
    await page.goto(base + "/setup", { waitUntil: "domcontentloaded" });
    await page.getByLabel("نوع API").selectOption("legacy");
    await page.getByLabel("نام کاربری پنل").waitFor();
    await page.getByLabel("نوع API").selectOption("console");
    assert.equal(await page.getByLabel("نام کاربری پنل").count(), 0);
    async function fillOwner() {
      await page.getByLabel("نام مالک", { exact: true }).fill("QA");
      await page.getByLabel("نام خانوادگی مالک").fill("Owner");
      await page.getByLabel("شماره همراه مالک").fill("۰۹۰۰۰۰۰۰۰۰۱");
      await page.getByLabel(/رمز عبور پنل مدیریت/).fill("QA-password");
    }
    await fillOwner();
    await page.getByLabel("شناسه الگوی OTP").fill("۳۷۸۴۳۸");
    const key = page.getByLabel("API Key ملی‌پیامک", { exact: true });
    await key.fill(" qa-console-key ");
    assert.equal(await key.getAttribute("type"), "password");
    await page.getByRole("button", { name: "نمایش کلید" }).click();
    assert.equal(await key.getAttribute("type"), "text");
    await page.getByRole("button", { name: "پنهان کردن کلید" }).click();
    await page.getByRole("button", { name: "ارسال کد OTP" }).click();
    await page.getByRole("alert").filter({ hasText: "کلید رد شد" }).waitFor();
    await page.getByRole("button", { name: "ارسال کد OTP" }).click();
    assert.equal(await page.getByRole("button", { name: "تایید و ساخت حساب مالک" }).isDisabled(), true);
    await page.getByLabel("کد پنج‌رقمی").fill("۱۲۳۴۵");
    assert.equal(await page.getByRole("button", { name: /ارسال مجدد کد تا/ }).isDisabled(), true);
    assert.equal(await page.getByText(/کد تست:/).count(), 0);
    await page.getByRole("button", { name: "تایید و ساخت حساب مالک" }).click();
    await page.getByRole("heading", { name: "راه‌اندازی انجام شد" }).waitFor();
    assert.equal(requestCount, 2);
    await page.reload({ waitUntil: "domcontentloaded" });
    await fillOwner();
    await page.getByRole("radio", { name: /حالت تست/ }).check();
    assert.equal(await page.getByLabel("API Key ملی‌پیامک", { exact: true }).count(), 0);
    await page.getByRole("button", { name: "ادامه و دریافت کد تست" }).click();
    await page.getByText(/کد تست:/).waitFor();
    await page.reload({ waitUntil: "domcontentloaded" });
    await fillOwner();
    await page.getByLabel("API Key ملی‌پیامک", { exact: true }).fill("qa-console-key");
    await page.getByRole("button", { name: "ارسال کد OTP" }).click();
    await page.getByRole("alert").filter({ hasText: "صبر کنید" }).waitFor();
    assert.equal(await page.getByRole("button", { name: /ارسال مجدد تا/ }).isDisabled(), true);
    assert.equal(requestCount, 4);
    assert.deepEqual(errors, []);
    console.log("PASS: setup console/legacy selector, credential masking, provider rejection/retry, Persian digits, OTP, completion, test mode and HTTP 429");
  } finally {
    await browser.close();
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
