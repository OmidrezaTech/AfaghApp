/* Synthetic browser checks. All API requests are intercepted; no live writes. */
const { chromium } = require(process.env.PLAYWRIGHT_PATH || "playwright");
const { fixture, user } = require("./ui-review.cjs");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const output = path.resolve(__dirname, "../.ui-review");

async function main() {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const checks = [];
  async function scenario(name, role, url, run, options = {}) {
    const current = {
      ...user,
      role: role || "customer",
      id: role === "operator" ? 2 : 1,
    };
    const context = await browser.newContext({
      viewport: { width: options.width || 1440, height: 900 },
      reducedMotion: "reduce",
    });
    if (role)
      await context.addInitScript((current) => {
        localStorage.setItem(
          "afagh-auth",
          JSON.stringify({
            state: { token: "ui-review", user: current },
            version: 0,
          }),
        );
        localStorage.setItem("afagh_token", "ui-review");
      }, current);
    let orderStatus = options.status;
    const writes = [];
    const errors = [];
    let fail = options.fail;
    await context.route("**/socket.io/**", (route) => route.abort());
    await context.route("**/api/**", async (route) => {
      const request = route.request();
      const p = new URL(request.url()).pathname;
      let data = fixture(request.url(), current);
      if (p === "/api/orders/1" && orderStatus)
        data = {
          ...data,
          status: orderStatus,
          invoice: orderStatus === "accepted" ? null : data.invoice,
        };
      if (fail && p === fail)
        return route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({ detail: "خطای آزمایشی اتصال" }),
        });
      if (request.method() !== "GET") {
        writes.push({
          path: p,
          method: request.method(),
          body: request.postData(),
        });
        if (p.endsWith("/chat") || p.endsWith("/messages"))
          data = {
            id: 99,
            senderId: current.id,
            senderRole: "user",
            kind: "text",
            body: "پیام آزمایشی",
            createdAt: "2026-10-05T08:30:00Z",
          };
        else if (p === "/api/users/me/online")
          data = { isOnline: JSON.parse(request.postData()).online };
        else if (p === "/api/vault/share") data = { sent: 1, messages: [] };
        else if (p.endsWith("/pay-from-wallet")) {
          orderStatus = "paid";
          data = { ok: true };
        } else if (p.endsWith("/invoice")) {
          orderStatus = "invoiced";
          data = { ok: true };
        } else if (!p.startsWith("/api/auth/") && p !== "/api/orders")
          data = { ok: true };
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(data),
      });
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    page.on("pageerror", (e) => errors.push(e.message));
    try {
      await page.goto("http://127.0.0.1:3100" + url, {
        waitUntil: "domcontentloaded",
      });
      if (role) await page.locator("#main-content").waitFor({ timeout: 30000 });
      await run({
        page,
        writes,
        recover: () => {
          fail = null;
        },
      });
      assert.deepEqual(errors, [], "Runtime errors");
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth + 1,
        ),
        false,
        "Document overflow",
      );
      checks.push({ name, passed: true });
      await page.screenshot({ path: path.join(output, `flow-${name}.png`) });
      console.log(name + ": passed");
    } catch (e) {
      checks.push({ name, passed: false, error: e.message });
      console.error(name + ": " + e.message);
      await page.screenshot({
        path: path.join(output, `flow-${name}-failed.png`),
      });
    } finally {
      await context.close();
    }
  }
  try {
    await scenario(
      "mobile-drawer",
      "admin",
      "/admin",
      async ({ page }) => {
        const trigger = page.getByRole("button", {
          name: "باز کردن منو",
          exact: true,
        });
        await trigger.click();
        const dialog = page.getByRole("dialog");
        await dialog.waitFor();
        await page.keyboard.press("Shift+Tab");
        assert.equal(
          await page.evaluate(
            () => !!document.activeElement.closest('[role="dialog"]'),
          ),
          true,
        );
        for (let i = 0; i < 35; i++) await page.keyboard.press("Tab");
        assert.equal(
          await page.evaluate(
            () => !!document.activeElement.closest('[role="dialog"]'),
          ),
          true,
        );
        const ids = await page.evaluate(() =>
          [...document.querySelectorAll("[id]")].map((e) => e.id),
        );
        assert.equal(ids.length, new Set(ids).size, "Duplicate IDs");
        await page.keyboard.press("Escape");
        await dialog.waitFor({ state: "detached" });
        assert.equal(
          await trigger.evaluate((el) => document.activeElement === el),
          true,
          "Restore focus",
        );
      },
      { width: 390 },
    );
    await scenario("theme-persistence", "admin", "/admin", async ({ page }) => {
      await page
        .getByRole("button", { name: "حالت تاریک", exact: true })
        .click();
      assert.equal(
        await page.evaluate(() =>
          document.documentElement.classList.contains("dark"),
        ),
        true,
      );
      await page.reload({ waitUntil: "domcontentloaded" });
      assert.equal(
        await page.evaluate(() =>
          document.documentElement.classList.contains("dark"),
        ),
        true,
      );
    });
    await scenario(
      "users-filters-pagination",
      "admin",
      "/admin/users",
      async ({ page }) => {
        await page.waitForFunction(
          () => document.querySelectorAll("tbody tr").length === 20,
        );
        await page
          .getByRole("button", { name: "صفحه بعد", exact: true })
          .click();
        assert.equal(await page.locator("tbody tr").count(), 7);
        await page
          .getByRole("button", { name: "اپراتورها", exact: true })
          .click();
        await page.waitForFunction(
          () => document.querySelectorAll("tbody tr").length === 9,
        );
        await page.getByLabel("وضعیت حساب").selectOption("active");
        await page.waitForTimeout(500);
        assert.ok((await page.locator("tbody tr").count()) < 9);
        await page.getByLabel("جستجوی کاربران").fill("no-results-1234");
        await page.getByText("کاربری یافت نشد", { exact: true }).waitFor();
      },
    );
    await scenario(
      "dashboard-error-retry",
      "admin",
      "/admin",
      async ({ page, recover }) => {
        await page
          .getByText("دریافت اطلاعات انجام نشد", { exact: true })
          .waitFor();
        recover();
        await page.getByRole("button", { name: "تلاش دوباره" }).click();
        await page
          .getByRole("heading", { name: "نمای کلی", exact: true })
          .waitFor();
      },
      { fail: "/api/admin/dashboard" },
    );
    await scenario(
      "order-create",
      "customer",
      "/app/new",
      async ({ page, writes }) => {
        await page.getByRole("button", { name: /خدمات خودرو/ }).click();
        await page.waitForURL("**/app/orders/1");
        assert.deepEqual(
          JSON.parse(writes.find((w) => w.path === "/api/orders").body),
          { serviceTypeId: 1, description: "" },
        );
        await page.getByLabel("پیام سفارش").waitFor();
        assert.equal(
          await page.evaluate(() => window.scrollY),
          0,
          "Conversation loads without jumping the document",
        );
      },
    );
    await scenario(
      "order-chat-and-vault",
      "customer",
      "/app/orders/1",
      async ({ page, writes }) => {
        await page.getByLabel("پیام سفارش").fill("پیام آزمایشی");
        await page.getByLabel("پیام سفارش").press("Enter");
        await page.getByText("پیام آزمایشی", { exact: true }).waitFor();
        assert.ok(
          writes
            .find((w) => w.path === "/api/orders/1/chat")
            .body.includes("پیام آزمایشی"),
        );
        await page
          .getByRole("button", { name: "از بانک مدارک", exact: true })
          .click();
        const dialog = page.getByRole("dialog");
        await dialog.getByRole("checkbox").check();
        await dialog.getByRole("button", { name: /ارسال.*قلم/ }).click();
        await dialog.waitFor({ state: "detached" });
        assert.deepEqual(
          JSON.parse(writes.find((w) => w.path === "/api/vault/share").body),
          { orderId: 1, itemIds: [1], newItems: [] },
        );
      },
    );
    await scenario(
      "wallet-payment",
      "customer",
      "/app/orders/1",
      async ({ page, writes }) => {
        await page
          .getByRole("button", { name: "پرداخت فوری از کیف پول" })
          .click();
        await page.getByText("پرداخت شما تایید شد", { exact: false }).waitFor();
        assert.ok(
          writes.find((w) => w.path === "/api/orders/1/pay-from-wallet"),
        );
      },
      { status: "invoiced", width: 390 },
    );
    await scenario(
      "operator-availability-accept",
      "operator",
      "/operator",
      async ({ page, writes }) => {
        await page
          .getByRole("button", { name: "خاموش کردن", exact: true })
          .click();
        await page
          .getByRole("button", { name: "آنلاین شو", exact: true })
          .waitFor();
        assert.deepEqual(
          JSON.parse(
            writes.find((w) => w.path === "/api/users/me/online").body,
          ),
          { online: false },
        );
        await page
          .getByRole("button", { name: /^قبول سفارش/ })
          .first()
          .click();
        await page.waitForURL("**/app/orders/2");
        assert.deepEqual(
          JSON.parse(writes.find((w) => w.path.endsWith("/accept")).body),
          { accept: true },
        );
      },
    );
    await scenario(
      "operator-invoice",
      "operator",
      "/app/orders/1",
      async ({ page, writes }) => {
        await page
          .getByRole("button", { name: /استعلام خلافی خودرو.*تومان/ })
          .click();
        await page.getByLabel("توضیحات ردیف صورتحساب").fill("بررسی خودرو");
        await page
          .getByRole("button", { name: "صدور فاکتور", exact: true })
          .click();
        await page
          .getByText("فاکتور صادر شده و منتظر پرداخت مشتری است.", {
            exact: false,
          })
          .waitFor();
        assert.deepEqual(
          JSON.parse(
            writes.find((w) => w.path === "/api/orders/1/invoice").body,
          ).items,
          [{ serviceItemId: 1, note: "بررسی خودرو" }],
        );
      },
      { status: "accepted" },
    );
    await scenario(
      "admin-chat-dialog",
      "admin",
      "/admin/orders?chat=1",
      async ({ page }) => {
        const dialog = page.getByRole("dialog");
        await dialog
          .getByText("ممنون، لطفاً نتیجه را همین‌جا اعلام کنید.", {
            exact: true,
          })
          .waitFor();
        await page.keyboard.press("Escape");
        await dialog.waitFor({ state: "detached" });
      },
      { width: 390 },
    );
    await scenario(
      "persian-calendar",
      "admin",
      "/admin/chats",
      async ({ page }) => {
        await page.getByLabel("از تاریخ", { exact: true }).focus();
        await page.keyboard.press("Enter");
        await page.locator(".rmdp-calendar").waitFor();
        await page
          .locator(".rmdp-day:not(.rmdp-disabled):not(.rmdp-deactive)")
          .filter({ hasText: "۱۵" })
          .first()
          .click();
        await page.getByRole("button", { name: "پاک کردن تاریخ" }).waitFor();
      },
    );
    await scenario(
      "institute-tabs",
      "institute_manager",
      "/institute/team",
      async ({ page }) => {
        for (const name of ["اعضا", "دعوت", "تقویم", "گزارش‌ها"]) {
          const button = page
            .getByRole("button", { name, exact: false })
            .filter({ has: page.locator("span") });
          const tab = page.locator(".tab").filter({ hasText: name });
          if (await tab.count()) {
            await tab.first().click();
            assert.equal(
              await tab.first().getAttribute("aria-pressed"),
              "true",
            );
          }
        }
      },
      { width: 390 },
    );
    await scenario(
      "support-mobile-chat",
      "support",
      "/support",
      async ({ page, writes }) => {
        await page.getByRole("button", { name: /سارا احمدی/ }).click();
        await page.getByLabel("پیام پشتیبانی").fill("پیام آزمایشی");
        await page.getByRole("button", { name: "ارسال", exact: true }).click();
        await page.getByText("پیام آزمایشی", { exact: true }).waitFor();
        assert.ok(
          writes.find(
            (w) => w.path === "/api/support/conversations/1/messages",
          ),
        );
      },
      { width: 390 },
    );
    await scenario(
      "otp-keyboard-login",
      null,
      "/login",
      async ({ page, writes }) => {
        await page
          .getByLabel("شماره موبایل", { exact: true })
          .fill("09121112233");
        await page.getByLabel("شماره موبایل", { exact: true }).press("Enter");
        const code = page.getByLabel(/کد ۵ رقمی پیامک‌شده/);
        await code.fill("12345");
        await code.press("Enter");
        await page.waitForURL("**/app");
        assert.deepEqual(
          JSON.parse(
            writes.find((w) => w.path === "/api/auth/verify-otp").body,
          ),
          { phone: "09121112233", code: "12345", fullName: "" },
        );
      },
      { width: 390 },
    );
    await scenario(
      "wallet-validation",
      "customer",
      "/app/wallet",
      async ({ page }) => {
        await page
          .getByRole("button", { name: "ثبت درخواست شارژ", exact: true })
          .click();
        await page
          .getByRole("alert")
          .filter({ hasText: "تصویر رسید واریز را انتخاب کنید" })
          .waitFor();
      },
    );
  } finally {
    await browser.close();
  }
  fs.writeFileSync(
    path.join(output, "interactions.json"),
    JSON.stringify(checks, null, 2),
  );
  assert.equal(
    checks.filter((c) => !c.passed).length,
    0,
    "See .ui-review/interactions.json",
  );
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
