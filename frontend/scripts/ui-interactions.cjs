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
    if (
      process.env.UI_INTERACTION_CASES &&
      !process.env.UI_INTERACTION_CASES.split(",").includes(name)
    )
      return;
    const current = {
      ...user,
      role: role || "customer",
      id: role === "operator" ? 2 : 1,
      permissions: options.permissions || user.permissions,
    };
    const context = await browser.newContext({
      viewport: { width: options.width || 1440, height: 900 },
      hasTouch: !!options.touch,
      isMobile: !!options.touch,
      reducedMotion:
        process.env.UI_REVIEW_MOTION || options.motion
          ? "no-preference"
          : "reduce",
      colorScheme: options.colorScheme || "light",
      // Motion assertions do not require recording. Explicit recording needs FFmpeg.
      recordVideo:
        process.env.UI_REVIEW_VIDEO === "1"
          ? {
              dir: path.join(output, "motion"),
              size: { width: options.width || 1440, height: 900 },
            }
          : undefined,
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
      if (options.messages && p.endsWith("/chat")) data = options.messages;
      if (options.invoice && p.endsWith("/chat"))
        data = [
          ...data,
          {
            id: 3,
            orderId: 1,
            kind: "system",
            meta: "invoice",
            senderId: 2,
            body: "",
            createdAt: "2026-10-05T08:30:00Z",
            data: {
              invoiceId: 1,
              amount: 250000,
              items: [
                {
                  title: "استعلام خلافی خودرو",
                  quantity: 1,
                  unitPrice: 250000,
                  total: 250000,
                },
              ],
            },
          },
          {
            id: 4,
            orderId: 1,
            kind: "system",
            meta: "payment_request",
            senderId: 2,
            body: "",
            createdAt: "2026-10-05T08:30:00Z",
            data: { invoiceId: 1, amount: 250000 },
          },
        ];
      if (options.emptyOrders && p === "/api/orders/mine") data = [];
      if (options.noDepositCards && p === "/api/deposit-cards") data = [];
      if (p === "/api/orders/1" && orderStatus)
        data = {
          ...data,
          status: orderStatus,
          invoice: orderStatus === "accepted" ? null : data.invoice,
        };
      if (
        fail &&
        p === fail &&
        (!options.failMethod || request.method() === options.failMethod)
      )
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
        else if (p === "/api/users/me" && request.method() === "PATCH") {
          data = { ...current, ...JSON.parse(request.postData()) };
          Object.assign(current, data);
        } else if (p === "/api/users/me/online")
          data = { isOnline: JSON.parse(request.postData()).online };
        else if (p === "/api/vault/share") data = { sent: 1, messages: [] };
        else if (p === "/api/wallet/charges")
          data = { ok: true, chargeId: 88, status: "pending" };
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
      await page.goto(
        (process.env.UI_REVIEW_BASE_URL || "http://127.0.0.1:3000") + url,
        {
          waitUntil: "domcontentloaded",
        },
      );
      await page
        .locator('[aria-label="در حال آماده‌سازی آفاق"]')
        .waitFor({ state: "detached", timeout: 30000 });
      if (role) await page.locator("#main-content").waitFor({ timeout: 30000 });
      await run({
        page,
        writes,
        recover: () => {
          fail = null;
        },
      });
      assert.deepEqual(errors, [], "Runtime errors");
      if (role) {
        const desktop = page.viewportSize().width >= 1200 && !options.touch;
        const staff = ["admin", "support"].includes(role);
        await page.locator("#main-content").waitFor({ state: "visible" });
        if (!staff)
          await page
            .locator(".bottom-dock")
            .waitFor({ state: desktop ? "hidden" : "visible" });
        assert.equal(
          await page.locator(".workspace-sidebar").isVisible(),
          desktop,
          "Desktop sidebar and compact dock are mutually exclusive",
        );
        assert.equal(
          await page.locator(".bottom-dock").isVisible(),
          !desktop && !staff,
        );
        if (staff && !desktop)
          assert.equal(
            await page
              .getByRole("button", { name: "باز کردن منوی پنل", exact: true })
              .isVisible(),
            true,
          );
        if (!desktop && !staff) {
          const dock = await page.locator(".bottom-dock").boundingBox();
          assert.ok(
            dock &&
              dock.height >= 60 &&
              dock.y + dock.height <= page.viewportSize().height + 1,
            "Dock stays inside compact viewport",
          );
          assert.equal(
            await page.locator('.bottom-dock a[href="/profile"]').count(),
            1,
            "Profile is a real destination",
          );
          assert.equal(
            await page.locator(".bottom-dock button").count(),
            0,
            "App navigation has no More overlay",
          );
        }
      }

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
      if (page.video())
        await page.video().saveAs(path.join(output, "motion", `${name}.webm`));
    }
  }
  try {
    await scenario(
      "service-discovery",
      null,
      "/",
      async ({ page }) => {
        const directory = page.locator("#services");
        const titles = directory.locator(".af-service-card h3");
        const title = await titles.first().innerText();
        const total = await titles.count();
        const search = directory.getByRole("searchbox", { name: "جستجوی خدمت" });
        await search.fill(title);
        await directory.getByRole("heading", { name: title, exact: true }).waitFor();
        assert.ok(await titles.count() <= total);
        await search.fill("no-service-1234");
        await directory.getByText("خدمتی با این فیلترها پیدا نشد.", { exact: true }).waitFor();
        await directory.getByRole("button", { name: "نمایش همه خدمات", exact: true }).click();
        assert.equal(await titles.count(), total);
      },
      { width: 390 },
    );
    await scenario("service-directory", null, "/services", async ({ page }) => {
      const categories = page.locator(".af-category-tile");
      const total = await categories.count();
      assert.ok(total > 0);
      const filter = page.locator(".af-filter-tags button").nth(1);
      await filter.click();
      assert.equal(await filter.getAttribute("aria-pressed"), "true");
      await page.locator(".af-service-card").first().waitFor();
      await page.getByRole("searchbox", { name: "جستجوی خدمت" }).fill("no-service-1234");
      await page.getByRole("button", { name: "نمایش همه خدمات", exact: true }).click();
      assert.equal(await categories.count(), total);
    });
    await scenario(
      "customer-overview-search",
      "customer",
      "/app",
      async ({ page }) => {
        await page
          .getByRole("heading", { name: "داشبورد", exact: true })
          .waitFor();
        await page
          .getByLabel("جستجو در درخواست‌ها", { exact: true })
          .fill("۲۵");
        assert.equal(await page.locator(".customer-order-row").count(), 1);
        await page
          .getByLabel("جستجو در درخواست‌ها", { exact: true })
          .fill("no-order-1234");
        await page
          .getByRole("heading", { name: "درخواستی پیدا نشد", exact: true })
          .waitFor();
        await page
          .getByRole("button", { name: "پاک کردن جستجو", exact: true })
          .click();
        await page.locator(".tab").filter({ hasText: "آرشیو" }).click();
        assert.equal(await page.locator(".customer-order-row").count(), 5);
        await page.locator(".tab").filter({ hasText: "در جریان" }).click();
        await page.locator(".customer-order-row").first().click();
        await page.getByLabel("پیام سفارش").waitFor();
        await page
          .getByRole("link", { name: "بازگشت به فهرست گفتگوها", exact: true })
          .click();
        await page
          .getByRole("heading", { name: "داشبورد", exact: true })
          .waitFor();
      },
      { width: 390 },
    );
    await scenario(
      "customer-profile-menu",
      "customer",
      "/app",
      async ({ page }) => {
        await page
          .getByRole("navigation", { name: "دسترسی سریع", exact: true })
          .getByRole("link", { name: "پروفایل من", exact: true })
          .click();
        await page.waitForURL("**/profile");
        await page
          .getByRole("navigation", { name: "بخش‌های حساب", exact: true })
          .getByRole("link", { name: /^پیگیری مشکلات/ })
          .click();
        await page.waitForURL("**/app/complaints");
        assert.equal(await page.getByRole("dialog").count(), 0);
      },
      { width: 360 },
    );
    await scenario(
      "public-mobile-anchor-menu",
      null,
      "/",
      async ({ page }) => {
        const menu = page.locator(".af-mobile-nav");
        const toggle = menu.locator(":scope > summary");
        await toggle.focus();
        await toggle.press("Enter");
        assert.equal(await menu.getAttribute("open"), "");
        await menu.getByRole("link", { name: "نحوه کار", exact: true }).click();
        await page.waitForURL("**/#order-process");
        await page.waitForFunction(() => !document.querySelector(".af-mobile-nav").open);
        await page.locator("#order-process").waitFor();
        await toggle.click();
        await toggle.press("Escape");
        await page.waitForFunction(() => !document.querySelector(".af-mobile-nav").open);
        assert.equal(await toggle.evaluate((node) => document.activeElement === node), true);
      },
      { width: 390 },
    );
    await scenario(
      "customer-empty-orders",
      "customer",
      "/app",
      async ({ page }) => {
        await page
          .getByRole("heading", {
            name: "برای اولین کار آماده‌اید؟",
            exact: true,
          })
          .waitFor();
        await page
          .getByRole("navigation", { name: "دسترسی سریع", exact: true })
          .getByRole("link", { name: "درخواست", exact: true })
          .click();
        await page.waitForURL("**/app/new");
      },
      { width: 360, emptyOrders: true },
    );
    await scenario(
      "customer-error-retry",
      "customer",
      "/app",
      async ({ page, recover }) => {
        await page
          .getByRole("heading", {
            name: "دریافت اطلاعات انجام نشد",
            exact: true,
          })
          .waitFor();
        recover();
        await page
          .getByRole("button", { name: "تلاش دوباره", exact: true })
          .click();
        await page
          .getByRole("heading", { name: "داشبورد", exact: true })
          .waitFor();
      },
      { fail: "/api/orders/mine" },
    );
    await scenario(
      "request-submit-retry",
      "customer",
      "/app/new",
      async ({ page, writes, recover }) => {
        await page
          .getByLabel("جستجوی دستهٔ خدمت", { exact: true })
          .fill("خلافی");
        assert.equal(await page.getByRole("radio").count(), 1);
        await page
          .getByRole("radio", { name: "خدمات خودرو", exact: true })
          .check();
        await page
          .getByRole("button", {
            name: "ثبت درخواست و شروع گفتگو",
            exact: true,
          })
          .click();
        await page
          .getByRole("alert")
          .filter({ hasText: "خطای آزمایشی اتصال" })
          .waitFor();
        assert.equal(
          await page
            .getByRole("radio", { name: "خدمات خودرو", exact: true })
            .isChecked(),
          true,
        );
        recover();
        await page
          .getByRole("button", {
            name: "ثبت درخواست و شروع گفتگو",
            exact: true,
          })
          .click();
        await page.waitForURL("**/app?order=1");
        assert.equal(
          writes.filter((write) => write.path === "/api/orders").length,
          1,
        );
      },
      { width: 390, fail: "/api/orders" },
    );
    await scenario(
      "profile-editor-keyboard",
      "admin",
      "/profile",
      async ({ page }) => {
        const trigger = page.getByRole("button", {
          name: "ویرایش پروفایل",
          exact: true,
        });
        await trigger.click();
        const dialog = page.getByRole("dialog", {
          name: "اطلاعات شخصی",
          exact: true,
        });
        await dialog
          .getByLabel("نام و نام خانوادگی", { exact: true })
          .waitFor();
        for (let i = 0; i < 20; i++) await page.keyboard.press("Tab");
        assert.equal(
          await page.evaluate(
            () => !!document.activeElement.closest('[role="dialog"]'),
          ),
          true,
        );
        await page.keyboard.press("Escape");
        await dialog.waitFor({ state: "detached" });
        assert.equal(
          await trigger.evaluate((node) => document.activeElement === node),
          true,
        );
      },
      { width: 390 },
    );
    await scenario("theme-persistence", "admin", "/admin", async ({ page }) => {
      const tokens = () => page.evaluate(() => {
        const style = getComputedStyle(document.documentElement);
        return { scheme: style.colorScheme, bg: style.getPropertyValue("--bg-rgb").trim(), ink: style.getPropertyValue("--ink-rgb").trim() };
      });
      await page.emulateMedia({ colorScheme: "light" });
      const light = await tokens();
      assert.equal(light.scheme, "light");
      await page.emulateMedia({ colorScheme: "dark" });
      await page.waitForFunction(() => getComputedStyle(document.documentElement).colorScheme === "dark");
      const dark = await tokens();
      assert.notEqual(dark.bg, light.bg);
      assert.notEqual(dark.ink, light.ink);
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForFunction(() => getComputedStyle(document.documentElement).colorScheme === "dark");
      assert.deepEqual(await tokens(), dark);
      await page.emulateMedia({ colorScheme: "light" });
      await page.waitForFunction(() => getComputedStyle(document.documentElement).colorScheme === "light");
      assert.deepEqual(await tokens(), light);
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
          .getByRole("heading", { name: "وضعیت عملیات", exact: true })
          .waitFor();
      },
      { fail: "/api/admin/dashboard" },
    );
    await scenario(
      "order-create",
      "customer",
      "/app/new",
      async ({ page, writes }) => {
        const submit = page.getByRole("button", {
          name: "ثبت درخواست و شروع گفتگو",
          exact: true,
        });
        assert.equal(await submit.isDisabled(), true);
        await page
          .getByRole("radio", { name: "خدمات خودرو", exact: true })
          .check();
        assert.equal(
          writes.filter((write) => write.path === "/api/orders").length,
          0,
          "Choosing a category does not create an order",
        );
        await page
          .getByRole("radio", { name: "امور مالیاتی", exact: true })
          .check();
        await page
          .getByRole("radio", { name: "خدمات خودرو", exact: true })
          .check();
        await submit.click();
        await page.waitForURL("**/app?order=1");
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
      "request-mobile-review",
      "customer",
      "/app/new",
      async ({ page, writes }) => {
        const category = page.getByRole("radio", {
          name: "خدمات خودرو",
          exact: true,
        });
        await category.check();
        await category.press("ArrowDown");
        assert.equal(
          await page
            .getByRole("radio", { name: "امور مالیاتی", exact: true })
            .isChecked(),
          true,
        );
        const action = page.getByRole("button", {
          name: "ثبت درخواست و شروع گفتگو",
          exact: true,
        });
        const bounds = await action.boundingBox();
        assert.ok(
          bounds && bounds.y >= 0 && bounds.y + bounds.height <= 838,
          "Review action stays above mobile navigation without scrolling",
        );
        assert.equal(
          writes.filter((write) => write.path === "/api/orders").length,
          0,
        );
      },
      { width: 360 },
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
          .getByRole("button", { name: "افزودن پیوست", exact: true })
          .click();
        await page
          .getByRole("button", { name: "بانک مدارک", exact: true })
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
      "messenger-drafts",
      "customer",
      "/app?order=1",
      async ({ page, writes }) => {
        const field = page.getByLabel("پیام سفارش");
        await field.fill("پیش‌نویس گفتگوی اول");
        await page.locator('.inbox-conversation[href="/app?order=2"]').click();
        await page.waitForURL("**/app?order=2");
        await field.waitFor();
        assert.equal(await field.inputValue(), "");
        await field.fill("پیش‌نویس گفتگوی دوم");
        await page.locator('.inbox-conversation[href="/app?order=1"]').click();
        await page.waitForURL("**/app?order=1");
        await page.waitForFunction(
          () =>
            document.querySelector('textarea[aria-label="پیام سفارش"]')
              ?.value === "پیش‌نویس گفتگوی اول",
        );
        await page.reload();
        await field.waitFor();
        assert.equal(await field.inputValue(), "پیش‌نویس گفتگوی اول");
        assert.equal(
          writes.filter((write) => write.path.endsWith("/chat")).length,
          0,
        );
      },
    );
    await scenario(
      "messenger-search",
      "customer",
      "/app?order=1",
      async ({ page, writes }) => {
        const searchButton = page.getByRole("button", {
          name: "جستجو در این گفتگو",
          exact: true,
        });
        await page.locator(".message-row").first().waitFor();
        await searchButton.click();
        const field = page.getByLabel("جستجو در پیام‌ها", { exact: true });
        await field.fill("آزمایشی");
        await page.locator(".message-row.is-search-result").waitFor();
        assert.equal(await page.locator(".message-text mark").count(), 3);
        assert.equal(
          await page
            .locator(".conversation-search [role=status]")
            .textContent(),
          "۱ از ۳",
        );
        await field.press("Enter");
        assert.equal(
          await page
            .locator(".conversation-search [role=status]")
            .textContent(),
          "۲ از ۳",
        );
        await field.fill("عبارت ناموجود");
        await page.getByText("نتیجه‌ای نیست", { exact: true }).waitFor();
        await field.press("Escape");
        assert.equal(await field.count(), 0);
        assert.equal(
          await searchButton.evaluate(
            (node) => node === document.activeElement,
          ),
          true,
        );
        assert.equal(writes.length, 0);
      },
      {
        width: 390,
        messages: [1, 2, 3].map((id) => ({
          id,
          senderId: id === 2 ? 1 : 2,
          kind: "text",
          body: `متن آزمایشی شماره ${id}`,
          createdAt: "2026-10-05T08:30:00Z",
        })),
      },
    );
    await scenario(
      "messenger-attachment-preview",
      "customer",
      "/app?order=1",
      async ({ page, writes }) => {
        const file = page.getByLabel("انتخاب فایل پیوست");
        await file.setInputFiles({
          name: "document.pdf",
          mimeType: "application/pdf",
          buffer: Buffer.from("synthetic preview document"),
        });
        await page.getByText("document.pdf", { exact: true }).waitFor();
        assert.equal(writes.length, 0, "Picking a file must not upload it");
        await page
          .getByRole("button", { name: "حذف پیوست پیش از ارسال", exact: true })
          .click();
        assert.equal(await page.locator(".composer-file-preview").count(), 0);
        await file.setInputFiles({
          name: "oversized.pdf",
          mimeType: "application/pdf",
          buffer: Buffer.alloc(10 * 1024 * 1024 + 1),
        });
        await page
          .getByText("حجم فایل باید کمتر از ۱۰ مگابایت باشد.", { exact: true })
          .waitFor();
        assert.equal(writes.length, 0);
        await file.setInputFiles({
          name: "document.pdf",
          mimeType: "application/pdf",
          buffer: Buffer.from("synthetic preview document"),
        });
        const field = page.getByLabel("پیام سفارش");
        await field.fill("مدارک درخواست");
        await field.press("Shift+Enter");
        await field.pressSequentially("توضیح فایل");
        assert.ok((await field.inputValue()).includes("\n"));
        assert.equal(writes.length, 0, "A new line must not send the message");
        await page
          .getByRole("button", { name: "ارسال پیام", exact: true })
          .click();
        await page.getByText("پیام آزمایشی", { exact: true }).waitFor();
        const sent = writes.filter((write) => write.path.endsWith("/chat"));
        assert.equal(sent.length, 1);
        assert.ok(sent[0].body.includes('filename="document.pdf"'));
        assert.ok(sent[0].body.includes("مدارک درخواست"));
        assert.ok(sent[0].body.includes("توضیح فایل"));
        assert.equal(await field.inputValue(), "");
        assert.equal(await page.locator(".composer-file-preview").count(), 0);
      },
      { width: 390 },
    );
    await scenario(
      "messenger-send-retry",
      "customer",
      "/app?order=1",
      async ({ page, writes, recover }) => {
        const field = page.getByLabel("پیام سفارش");
        await field.fill("پیام حفظ‌شده پس از خطا");
        await field.press("Enter");
        await page
          .getByText("خطای آزمایشی اتصال", { exact: true })
          .last()
          .waitFor();
        assert.equal(await field.inputValue(), "پیام حفظ‌شده پس از خطا");
        recover();
        await field.press("Enter");
        await page.getByText("پیام آزمایشی", { exact: true }).waitFor();
        assert.equal(await field.inputValue(), "");
        assert.equal(
          writes.filter((write) => write.path.endsWith("/chat")).length,
          1,
        );
      },
      { fail: "/api/orders/1/chat" },
    );
    await scenario(
      "messenger-history-scroll",
      "customer",
      "/app?order=1",
      async ({ page }) => {
        await page.locator('[data-message-id="80"]').waitFor();
        await page.waitForFunction(() => {
          const area = document.querySelector(".message-history");
          return (
            area && area.scrollHeight - area.scrollTop - area.clientHeight < 100
          );
        });
        await page.locator(".message-history").evaluate((area) => {
          area.scrollTop = 0;
        });
        const jump = page.getByRole("button", {
          name: "رفتن به آخرین پیام",
          exact: true,
        });
        await jump.waitFor();
        await page.evaluate(() =>
          window.dispatchEvent(
            new CustomEvent("afagh:message:new", {
              detail: {
                orderId: 1,
                message: {
                  id: 81,
                  senderId: 2,
                  kind: "text",
                  body: "پیام تازه هنگام خواندن تاریخچه",
                  createdAt: "2026-10-05T08:30:00Z",
                },
              },
            }),
          ),
        );
        await page
          .locator('[data-message-id="81"]')
          .waitFor({ state: "attached" });
        assert.equal(
          await page
            .locator(".message-history")
            .evaluate((area) => area.scrollTop),
          0,
        );
        await jump.click();
        await page.waitForFunction(() => {
          const area = document.querySelector(".message-history");
          return (
            area && area.scrollHeight - area.scrollTop - area.clientHeight < 5
          );
        });
        await page.setViewportSize({ width: 390, height: 500 });
        const composer = await page.getByLabel("پیام سفارش").boundingBox();
        assert.ok(
          composer && composer.y >= 0 && composer.y + composer.height <= 500,
          "Composer stays in the smaller visual viewport",
        );
        assert.equal(
          await page
            .getByRole("navigation", { name: "دسترسی سریع", exact: true })
            .isVisible(),
          true,
        );
      },
      {
        width: 390,
        messages: Array.from({ length: 80 }, (_, index) => ({
          id: index + 1,
          senderId: index % 2 ? 1 : 2,
          kind: "text",
          body: `پیام شماره ${index + 1} برای بررسی حفظ موقعیت تاریخچهٔ گفتگو`,
          createdAt: "2026-10-05T08:30:00Z",
        })),
      },
    );
    await scenario(
      "messenger-archive-files",
      "customer",
      "/app?order=1",
      async ({ page, writes }) => {
        await page.locator(".conversation-closed").waitFor();
        assert.equal(await page.getByLabel("پیام سفارش").count(), 0);
        await page
          .getByRole("button", { name: "گزینه‌های گفتگو", exact: true })
          .click();
        await page
          .getByRole("button", { name: "فایل‌های گفتگو", exact: true })
          .click();
        const dialog = page.getByRole("dialog", {
          name: "فایل‌های گفتگو",
          exact: true,
        });
        await dialog.getByRole("link", { name: /مدارک.pdf/ }).waitFor();
        await page.keyboard.press("Escape");
        await dialog.waitFor({ state: "detached" });
        await page
          .getByRole("button", { name: "جستجو در این گفتگو", exact: true })
          .click();
        await page
          .getByLabel("جستجو در پیام‌ها", { exact: true })
          .fill("مدارک");
        await page.locator(".message-row.is-search-result").waitFor();
        await page
          .getByLabel("جستجو در پیام‌ها", { exact: true })
          .press("Escape");
        await page
          .getByRole("button", {
            name: "اطلاعات بیشتر درباره سفارش و مخاطب",
            exact: true,
          })
          .click();
        const info = page.getByRole("dialog", {
          name: "اطلاعات گفتگو",
          exact: true,
        });
        await info
          .getByRole("heading", { name: "علی رضایی", exact: true })
          .waitFor();
        await info
          .getByText("همراه شما در انجام خدمات اداری", { exact: true })
          .waitFor();
        await page.keyboard.press("Escape");
        await info.waitFor({ state: "detached" });
        assert.equal(writes.length, 0);
      },
      {
        width: 390,
        status: "completed",
        messages: [
          {
            id: 1,
            senderId: 2,
            kind: "file",
            body: "مدارک آماده شد",
            fileUrl: "/uploads/ui-review.pdf",
            fileName: "مدارک.pdf",
            createdAt: "2026-10-05T08:30:00Z",
          },
        ],
      },
    );
    await scenario(
      "wallet-payment",
      "customer",
      "/app/orders/1",
      async ({ page, writes }) => {
        const payment = page.waitForResponse((response) =>
          response.url().endsWith("/pay-from-wallet"),
        );
        await page
          .getByRole("button", { name: "پرداخت از کیف پول", exact: true })
          .click();
        await payment;
        assert.ok(
          writes.find((w) => w.path === "/api/orders/1/pay-from-wallet"),
        );
      },
      { status: "invoiced", width: 390, invoice: true },
    );
    await scenario(
      "operator-availability-accept",
      "operator",
      "/operator",
      async ({ page, writes }) => {
        await page
          .getByRole("button", { name: "پایان فعالیت", exact: true })
          .click();
        await page
          .getByRole("button", { name: "شروع فعالیت", exact: true })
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
        await page.waitForURL("**/operator/jobs?order=2");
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
          .getByRole("button", { name: "صدور فاکتور", exact: true })
          .click();
        await page
          .getByRole("button", { name: /استعلام خلافی خودرو.*تومان/ })
          .click();
        await page
          .getByLabel("توضیح استعلام خلافی خودرو", { exact: true })
          .fill("بررسی خودرو");
        await page
          .getByRole("button", { name: "صدور فاکتور جدید", exact: true })
          .click();
        await page.getByRole("dialog").waitFor({ state: "detached" });
        assert.deepEqual(
          JSON.parse(
            writes.find((w) => w.path === "/api/orders/1/invoice").body,
          ).items,
          [{ serviceItemId: 1, quantity: 1, note: "بررسی خودرو" }],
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
      "admin-chat-late-response",
      "admin",
      "/admin/orders",
      async ({ page }) => {
        let releaseFirst;
        let firstStarted;
        const started = new Promise((resolve) => { firstStarted = resolve; });
        const held = new Promise((resolve) => { releaseFirst = resolve; });
        await page.route("**/api/admin/orders/*/chat", async (route) => {
          const orderId = Number(new URL(route.request().url()).pathname.split("/")[4]);
          if (orderId === 1) {
            firstStarted();
            await held;
          }
          return route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify([{ id: orderId, senderId: 1, body: `پیام ویژه سفارش ${orderId}`, createdAt: null }]),
          });
        });
        try {
          await page.getByRole("button", { name: "مشاهده گفتگوی سفارش 1", exact: true }).click();
          await started;
          await page.getByRole("dialog").getByRole("button", { name: "بستن" }).click();
          await page.getByRole("dialog").waitFor({ state: "detached" });
          await page.getByRole("button", { name: "مشاهده گفتگوی سفارش 2", exact: true }).click();
          const dialog = page.getByRole("dialog");
          await dialog.getByText("پیام ویژه سفارش 2", { exact: true }).waitFor();
          const lateResponse = page.waitForResponse((response) => response.url().endsWith("/api/admin/orders/1/chat"));
          releaseFirst();
          await lateResponse;
          // The stale network response has returned; allow React to handle it.
          await page.waitForTimeout(200);
          assert.equal(await dialog.getByText("پیام ویژه سفارش 1", { exact: true }).count(), 0);
          assert.equal(await dialog.getByText("پیام ویژه سفارش 2", { exact: true }).count(), 1);
        } finally {
          releaseFirst();
        }
      },
    );
    await scenario(
      "admin-persian-order-search",
      "admin",
      "/admin/orders",
      async ({ page }) => {
        const search = page.getByRole("textbox", { name: "جستجوی سفارش" });
        await search.fill("۲۵");
        await page.getByRole("button", { name: "مشاهده گفتگوی سفارش 25", exact: true }).waitFor();
        assert.equal(await page.getByRole("button", { name: "مشاهده گفتگوی سفارش 1", exact: true }).count(), 0);
      },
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
      "institute-report-retry",
      "institute_manager",
      "/institute/team",
      async ({ page, recover }) => {
        await page.getByText("دریافت اطلاعات انجام نشد", { exact: true }).waitFor();
        recover();
        await page.getByRole("button", { name: "تلاش دوباره", exact: true }).click();
        await page.getByText("علی رضایی", { exact: true }).first().waitFor();
        assert.equal(await page.getByText("دریافت اطلاعات انجام نشد", { exact: true }).count(), 0);
      },
      { fail: "/api/users/institute/reports" },
    );
    await scenario(
      "support-mobile-chat",
      "support",
      "/support",
      async ({ page, writes }) => {
        await page.getByRole("button", { name: /سارا احمدی/ }).click();
        await page.getByRole("button", { name: /راهنمایی سفارش/ }).click();
        await page.getByLabel("پیام پشتیبانی").fill("پیام آزمایشی");
        await page
          .getByRole("button", { name: "ارسال پیام", exact: true })
          .click();
        await page.getByText("پیام آزمایشی", { exact: true }).waitFor();
        assert.ok(
          writes.find((w) => w.path === "/api/support/requests/1/messages"),
        );
      },
      { width: 390 },
    );
    await scenario(
      "otp-keyboard-login",
      null,
      "/login",
      async ({ page, writes }) => {
        await page.getByLabel("شماره موبایل", { exact: true }).fill("۱۲۳۴۵");
        assert.equal(
          await page
            .getByRole("button", { name: "ادامه", exact: true })
            .isDisabled(),
          true,
        );
        assert.equal(writes.length, 0);
        await page
          .getByLabel("شماره موبایل", { exact: true })
          .fill("+۹۸۹۱۲۱۱۱۲۲۳۳");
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
      "adaptive-navigation",
      "customer",
      "/app",
      async ({ page, writes }) => {
        const dock = page.getByRole("navigation", {
          name: "دسترسی سریع",
          exact: true,
        });
        assert.equal(
          await page.locator(".workspace-sidebar").isVisible(),
          true,
        );
        assert.equal(await dock.isVisible(), false);
        await page.locator(".workspace-sidebar-create").click();
        await page.waitForURL("**/app/new");
        await page.setViewportSize({ width: 1024, height: 900 });
        assert.equal(await dock.isVisible(), true);
        await page
          .getByRole("radio", { name: "خدمات خودرو", exact: true })
          .check();
        assert.equal(
          writes.filter((write) => write.path === "/api/orders").length,
          0,
        );
        await page.setViewportSize({ width: 390, height: 844 });
        const action = await page
          .getByRole("button", {
            name: "ثبت درخواست و شروع گفتگو",
            exact: true,
          })
          .boundingBox();
        const dockBounds = await dock.boundingBox();
        assert.ok(
          action && dockBounds && action.y + action.height < dockBounds.y,
        );
        await dock
          .getByRole("link", { name: "پروفایل من", exact: true })
          .click();
        await page.waitForURL("**/profile");
        assert.equal(
          await dock
            .getByRole("link", { name: "پروفایل من", exact: true })
            .getAttribute("aria-current"),
          "page",
        );
        await page
          .getByRole("heading", { name: "بخش‌های من", exact: true })
          .waitFor();
        assert.equal(await page.getByRole("dialog").count(), 0);
      },
    );
    await scenario(
      "profile-permissions",
      "support",
      "/admin",
      async ({ page }) => {
        await page
          .getByRole("button", { name: "باز کردن منوی پنل", exact: true })
          .click();
        const drawer = page.getByRole("dialog", {
          name: "منوی مدیریت",
          exact: true,
        });
        const dock = drawer.getByRole("navigation", {
          name: "منوی اصلی",
          exact: true,
        });
        await dock
          .getByRole("button", { name: "ارتباط با کاربران", exact: true })
          .click();
        assert.deepEqual(
          await dock
            .getByRole("link")
            .evaluateAll((links) =>
              links.map((link) => link.getAttribute("href")),
            ),
          ["/admin", "/admin/chats", "/support"],
        );
        await drawer
          .getByRole("link", { name: "پروفایل من", exact: true })
          .click();
        await page.waitForURL("**/profile");
        const menu = page.getByRole("navigation", {
          name: "بخش‌های حساب",
          exact: true,
        });
        assert.equal(
          await menu
            .locator(
              'a[href="/admin/users"], a[href="/admin/payments"], a[href="/admin/settings"]',
            )
            .count(),
          0,
        );
        await menu
          .getByRole("link", { name: "پشتیبانی کاربران", exact: true })
          .click();
        await page.waitForURL("**/support");
      },
      { width: 390, permissions: { dashboard: true, chats: true } },
    );
    await scenario(
      "motion-profile-navigation",
      "customer",
      "/app",
      async ({ page }) => {
        const dock = page.getByRole("navigation", {
          name: "دسترسی سریع",
          exact: true,
        });
        await dock.waitFor();
        await page.waitForFunction(() =>
          document.querySelector(".customer-dashboard"),
        );
        await page.locator(".customer-order-row").first().waitFor();
        await page
          .locator(".bottom-dock")
          .evaluate(async (node) =>
            Promise.all(
              node
                .getAnimations()
                .map((animation) => animation.finished.catch(() => {})),
            ),
          );
        await page.evaluate(() => {
          document
            .querySelector('.bottom-dock a[href="/app/vault"]')
            .addEventListener(
              "click",
              () => {
                window.__dockFrames = [];
                window.__dockDone = false;
                const start = performance.now();
                const sample = (time) => {
                  window.__dockFrames.push({
                    time: time - start,
                    transform: document.querySelector(".bottom-dock-indicator")
                      ? getComputedStyle(
                          document.querySelector(".bottom-dock-indicator"),
                        ).transform
                      : "missing",
                  });
                  if (time - start < 650) requestAnimationFrame(sample);
                  else window.__dockDone = true;
                };
                requestAnimationFrame(sample);
              },
              { once: true },
            );
        });
        await dock.getByRole("link", { name: "مدارک", exact: true }).click();
        await page.waitForFunction(() => window.__dockDone);
        const frames = await page.evaluate(() => window.__dockFrames);
        fs.mkdirSync(path.join(output, "motion"), { recursive: true });
        fs.writeFileSync(
          path.join(output, "motion", "dock-frames.json"),
          JSON.stringify(frames),
        );
        assert.ok(
          new Set(
            frames
              .filter((frame) => frame.transform.startsWith("matrix"))
              .map((frame) => frame.transform),
          ).size > 2,
          "The active indicator moves through intermediate positions",
        );
        await dock
          .getByRole("link", { name: "پروفایل من", exact: true })
          .click();
        await page.waitForURL("**/profile");
        const trigger = page.getByRole("button", {
          name: "ویرایش پروفایل",
          exact: true,
        });
        await trigger.click();
        const dialog = page.getByRole("dialog");
        assert.equal(
          await dialog.evaluate((node) => getComputedStyle(node).animationName),
          "afagh-sheet-in",
        );
        await dialog.evaluate(async (node) =>
          Promise.all(
            node
              .getAnimations()
              .map((animation) => animation.finished.catch(() => {})),
          ),
        );
        await page.screenshot({
          path: path.join(output, "motion", "sheet-open.png"),
        });
        await page.waitForTimeout(220);
        await page.keyboard.press("Escape");
        assert.equal(
          await page.locator('.dialog-backdrop[data-state="closing"]').count(),
          1,
          "Exit is animated before unmount",
        );
        await page.locator(".dialog-backdrop").waitFor({ state: "detached" });
        await dock.getByRole("link", { name: "داشبورد", exact: true }).click();
        await page.locator(".customer-order-row").first().click();
        await page.locator('.message-history[aria-busy="false"]').waitFor();
        await page
          .getByLabel("پیام سفارش")
          .pressSequentially("بررسی موشن پیام تازه", { delay: 35 });
        await page.getByLabel("پیام سفارش").press("Enter");
        const latest = page.locator('.message-row[data-new="true"]');
        await latest.waitFor();
        assert.equal(
          await latest.evaluate((node) => getComputedStyle(node).animationName),
          "afagh-message-in",
        );
        assert.equal(
          await page
            .locator('[data-message-id="1"]')
            .evaluate((node) => getComputedStyle(node).animationName),
          "none",
        );
        await latest.evaluate(async (node) =>
          Promise.all(
            node
              .getAnimations()
              .map((animation) => animation.finished.catch(() => {})),
          ),
        );
        await page.waitForTimeout(180);
      },
      { width: 390, motion: true },
    );
    await scenario(
      "motion-public-reduced",
      null,
      "/",
      async ({ page }) => {
        const journey = page.locator("#order-process");
        const panel = journey.locator(".af-order-panel");
        await page.emulateMedia({ reducedMotion: "no-preference" });
        await journey.locator('[aria-live="off"]').waitFor();
        assert.equal(await panel.evaluate((node) => getComputedStyle(node).animationName), "af-order-appear");
        await page.emulateMedia({ reducedMotion: "reduce" });
        await journey.locator('[aria-live="polite"]').waitFor();
        assert.equal(await panel.evaluate((node) => getComputedStyle(node).animationName), "none");
        const menu = page.locator(".af-mobile-nav");
        await menu.locator(":scope > summary").click();
        await menu.locator(".af-megamenu > summary").click();
        await menu.getByRole("link", { name: "فهرست کامل", exact: true }).click();
        await page.waitForURL("**/services");
        await page.locator(".af-category-tile").first().waitFor();
      },
      { width: 390 },
    );
    await scenario(
      "wide-touch-tablet",
      "customer",
      "/profile",
      async ({ page }) => {
        assert.equal(
          await page.locator(".workspace-sidebar").isVisible(),
          false,
        );
        await page
          .getByRole("navigation", { name: "دسترسی سریع", exact: true })
          .getByRole("link", { name: "مدارک", exact: true })
          .click();
        await page.waitForURL("**/app/vault");
      },
      { width: 1366, touch: true },
    );
    await scenario(
      "profile-save-retry",
      "customer",
      "/profile",
      async ({ page, writes, recover }) => {
        await page
          .getByRole("button", { name: "ویرایش پروفایل", exact: true })
          .click();
        const dialog = page.getByRole("dialog", {
          name: "اطلاعات شخصی",
          exact: true,
        });
        const name = dialog.getByLabel("نام و نام خانوادگی", { exact: true });
        await name.fill("سارا احمدی جدید");
        assert.equal(await dialog.getByLabel(/کد ملی/).isDisabled(), true);
        await dialog
          .getByRole("button", { name: "ذخیره تغییرات", exact: true })
          .click();
        await dialog.getByText("خطای آزمایشی اتصال", { exact: true }).waitFor();
        assert.equal(await name.inputValue(), "سارا احمدی جدید");
        recover();
        await dialog
          .getByRole("button", { name: "ذخیره تغییرات", exact: true })
          .click();
        await dialog.waitFor({ state: "detached" });
        await page
          .getByRole("heading", { name: "سارا احمدی جدید", exact: true })
          .waitFor();
        const update = writes.filter((write) => write.path === "/api/users/me");
        assert.equal(update.length, 1);
        assert.equal(JSON.parse(update[0].body).nationalId, user.nationalId);
      },
      { width: 390, fail: "/api/users/me", failMethod: "PATCH" },
    );
    await scenario(
      "profile-load-retry",
      "customer",
      "/profile",
      async ({ page, writes, recover }) => {
        await page
          .getByRole("button", { name: "ویرایش پروفایل", exact: true })
          .click();
        const dialog = page.getByRole("dialog");
        await dialog.getByText("خطای آزمایشی اتصال", { exact: true }).waitFor();
        recover();
        await dialog
          .getByRole("button", { name: "تلاش دوباره", exact: true })
          .click();
        await dialog
          .getByLabel("نام و نام خانوادگی", { exact: true })
          .waitFor();
        assert.equal(writes.length, 0);
        await page.keyboard.press("Escape");
      },
      { width: 390, fail: "/api/users/me", failMethod: "GET" },
    );
    await scenario(
      "profile-professional",
      "operator",
      "/profile",
      async ({ page }) => {
        await page.getByRole("link", { name: /^مؤسسه و عملکرد/ }).click();
        await page
          .getByRole("heading", { name: "موسسه", exact: true })
          .waitFor();
        await page
          .getByLabel("کد عضویت مؤسسه", { exact: true })
          .fill("TEST-CODE");
        await page
          .getByRole("heading", { name: "نمودار عملکرد من", exact: true })
          .waitFor();
      },
      { width: 1024 },
    );
    await scenario(
      "profile-signed-out",
      null,
      "/profile",
      async ({ page, writes }) => {
        await page.waitForURL("**/login");
        await page.getByLabel("شماره موبایل", { exact: true }).waitFor();
        assert.equal(writes.length, 0);
      },
      { width: 390 },
    );
    await scenario(
      "wallet-validation",
      "customer",
      "/app/wallet",
      async ({ page, writes }) => {
        await page
          .getByRole("link", { name: "شارژ کیف پول", exact: true })
          .click();
        await page.waitForURL("**/app/wallet/charge");
        await page
          .getByRole("button", {
            name: "ادامه و نمایش کارت واریز",
            exact: true,
          })
          .click();
        await page
          .getByText("مبلغ شارژ را به تومان و بیشتر از صفر وارد کنید.", {
            exact: true,
          })
          .waitFor();
        await page
          .getByLabel("مبلغ شارژ (تومان)", { exact: true })
          .fill("۲۵۰۰۰۰");
        await page
          .getByRole("button", {
            name: "ادامه و نمایش کارت واریز",
            exact: true,
          })
          .click();
        await page
          .getByRole("button", { name: "ثبت درخواست شارژ", exact: true })
          .click();
        await page
          .getByText("تصویر رسید واریز را انتخاب کنید", { exact: true })
          .waitFor();
        assert.equal(writes.length, 0);
      },
      { width: 390 },
    );
    await scenario(
      "wallet-topup-retry",
      "customer",
      "/app/wallet/charge",
      async ({ page, writes, recover }) => {
        await page
          .getByLabel("مبلغ شارژ (تومان)", { exact: true })
          .fill("۲۵۰۰۰۰");
        await page
          .getByRole("button", {
            name: "ادامه و نمایش کارت واریز",
            exact: true,
          })
          .click();
        await page
          .getByLabel("انتخاب رسید واریز", { exact: true })
          .setInputFiles({
            name: "receipt.pdf",
            mimeType: "application/pdf",
            buffer: Buffer.from("synthetic bank receipt"),
          });
        await page
          .getByRole("button", { name: "ثبت درخواست شارژ", exact: true })
          .click();
        await page.getByText("خطای آزمایشی اتصال", { exact: true }).waitFor();
        assert.equal(
          await page.getByText("receipt.pdf", { exact: true }).isVisible(),
          true,
        );
        recover();
        await page
          .getByRole("button", { name: "ثبت درخواست شارژ", exact: true })
          .click();
        await page
          .getByRole("heading", { name: "رسید شما ثبت شد", exact: true })
          .waitFor();
        await page.getByText(/درخواست شارژ در انتظار بررسی مدیر است/).waitFor();
        const requests = writes.filter(
          (write) => write.path === "/api/wallet/charges",
        );
        assert.equal(requests.length, 1);
        assert.ok(requests[0].body.includes("250000"));
        assert.ok(requests[0].body.includes('filename="receipt.pdf"'));
        await page
          .getByRole("link", { name: "مشاهدهٔ وضعیت در کیف پول", exact: true })
          .click();
        await page.waitForURL("**/app/wallet");
        await page.locator(".wallet-balance-amount").waitFor();
        assert.ok(
          (await page.locator(".wallet-balance-amount").textContent()).includes(
            "۱٬۲۵۰٬۰۰۰",
          ),
          "A submitted receipt does not credit the balance",
        );
      },
      { width: 390, fail: "/api/wallet/charges", failMethod: "POST" },
    );
    await scenario(
      "wallet-topup-no-card",
      "customer",
      "/app/wallet/charge",
      async ({ page, writes }) => {
        await page
          .getByLabel("مبلغ شارژ (تومان)", { exact: true })
          .fill("100000");
        await page
          .getByRole("button", {
            name: "ادامه و نمایش کارت واریز",
            exact: true,
          })
          .click();
        await page
          .getByRole("heading", { name: "کارت واریز فعال نیست", exact: true })
          .waitFor();
        assert.equal(
          await page
            .getByRole("button", { name: "ثبت درخواست شارژ", exact: true })
            .count(),
          0,
        );
        assert.equal(writes.length, 0);
      },
      { noDepositCards: true },
    );
    await scenario(
      "mobile-menu-order",
      "customer",
      "/app",
      async ({ page }) => {
        const dock = page.getByRole("navigation", {
          name: "دسترسی سریع",
          exact: true,
        });
        assert.deepEqual(
          await dock
            .getByRole("link")
            .allTextContents()
            .then((labels) => labels.map((label) => label.trim())),
          ["داشبورد", "مدارک", "درخواست", "کیف پول", "پروفایل من"],
        );
        const request = await dock
          .getByRole("link", { name: "درخواست", exact: true })
          .boundingBox();
        assert.ok(
          request && Math.abs(request.x + request.width / 2 - 195) < 2,
          "Request stays at the center",
        );
        assert.equal(
          await page
            .locator(
              ".customer-guide-card, .customer-stats, .customer-quick-links, .customer-welcome",
            )
            .count(),
          0,
        );
        assert.equal(
          await page
            .locator(
              '#main-content a[href="/app/new"], .workspace-topbar a[href="/app/new"], .workspace-topbar a[href="/profile"]',
            )
            .count(),
          0,
        );
      },
      { width: 390 },
    );
    await scenario(
      "floating-vault-share",
      "customer",
      "/app/vault",
      async ({ page, writes }) => {
        const action = page.getByRole("button", {
          name: "فرستادن به اپراتور",
          exact: true,
        });
        const box = await action.boundingBox();
        const dock = await page.locator(".bottom-dock").boundingBox();
        assert.ok(
          box && dock && box.x < 25 && box.y + box.height < dock.y,
          "Floating action clears the bottom dock",
        );
        await action.click();
        await page.getByRole("dialog").waitFor();
        assert.equal(writes.length, 0);
        await page.keyboard.press("Escape");
      },
      { width: 390 },
    );
    await scenario("landing-header", null, "/", async ({ page }) => {
      assert.equal(await page.locator(".site-sidebar").count(), 0);
      assert.equal(await page.locator(".bottom-dock").count(), 0);
      const header = page.locator(".af-header");
      const box = await header.boundingBox();
      assert.ok(box && box.height < 100 && box.width >= 1400);
      const nav = header.getByRole("navigation", { name: "منوی سایت", exact: true });
      assert.equal(await nav.getByRole("link", { name: "آموزش و وبلاگ", exact: true }).getAttribute("href"), "/blog");
      assert.equal(await nav.getByRole("link", { name: "اطلاعیه‌ها", exact: true }).getAttribute("href"), "/announcements");
      await nav.locator(".af-megamenu > summary").click();
      await nav.getByRole("link", { name: "فهرست کامل", exact: true }).click();
      await page.waitForURL("**/services");
      await page.locator(".af-category-tile").first().waitFor();
    });
    await scenario(
      "landing-tablet-navigation",
      null,
      "/",
      async ({ page }) => {
        assert.equal(await page.locator(".bottom-dock").count(), 0);
        const menu = page.locator(".af-mobile-nav");
        const toggle = menu.locator(":scope > summary");
        await toggle.click();
        const blog = menu.getByRole("link", { name: "آموزش و وبلاگ", exact: true });
        await blog.waitFor();
        assert.equal(await blog.getAttribute("href"), "/blog");
        await toggle.click();
        await blog.waitFor({ state: "hidden" });
      },
      { width: 720, touch: true },
    );
    await scenario(
      "vault-section-switch",
      "customer",
      "/app/vault",
      async ({ page, writes }) => {
        const sections = page.getByRole("group", {
          name: "بخش‌های بانک مدارک",
          exact: true,
        });
        const texts = sections.getByRole("button", { name: /^متن‌های مهم/ });
        const files = sections.getByRole("button", { name: /^فایل‌های مهم/ });
        assert.equal(await texts.getAttribute("aria-pressed"), "true");
        await files.click();
        await page
          .getByRole("heading", { name: "افزودن فایل مهم", exact: true })
          .waitFor();
        await page
          .getByText("هنوز فایلی آپلود نکرده‌اید", { exact: false })
          .waitFor();
        assert.equal(await files.getAttribute("aria-pressed"), "true");
        assert.equal(await texts.getAttribute("aria-pressed"), "false");
        await texts.press("Enter");
        await page
          .getByRole("heading", { name: "افزودن متن مهم", exact: true })
          .waitFor();
        await page.getByText("کد ملی", { exact: true }).waitFor();
        assert.equal(await texts.getAttribute("aria-pressed"), "true");
        assert.equal(writes.length, 0);
      },
      { width: 390 },
    );
    await scenario(
      "desktop-operator-chart",
      "operator",
      "/operator",
      async ({ page }) => {
        const sidebar = page.getByRole("complementary", {
          name: "ناوبری پنل",
          exact: true,
        });
        assert.equal(await sidebar.isVisible(), true);
        const chart = page.locator(".workspace-trend-chart").first();
        await chart.waitFor();
        await chart.getByRole("button", { name: /درآمد تکمیل‌شده/ }).click();
        assert.equal(
          await chart
            .getByRole("img", { name: "نمودار درآمد تکمیل‌شده", exact: true })
            .isVisible(),
          true,
        );
        const plot = chart.getByRole("group", { name: /^جزئیات نمودار/ });
        await plot.press("Home");
        const detail = chart.getByRole("status");
        await detail.waitFor();
        const first = await detail.innerText();
        await plot.press("ArrowRight");
        assert.notEqual(await detail.innerText(), first);
        const box = await detail.boundingBox();
        assert.ok(
          box && box.x >= 0 && box.x + box.width <= page.viewportSize().width,
        );
        await plot.press("Escape");
        assert.equal(await chart.getByRole("status").count(), 0);
      },
    );
    await scenario(
      "admin-sidebar-search",
      "admin",
      "/admin",
      async ({ page }) => {
        const sidebar = page.locator(".workspace-sidebar");
        await sidebar
          .getByRole("searchbox", { name: "جستجو در منو", exact: true })
          .fill("نرخ");
        const rate = sidebar.getByRole("link", {
          name: "نرخنامه",
          exact: true,
        });
        await rate.waitFor();
        assert.equal(
          await sidebar.locator('a[href="/admin/users"]').count(),
          0,
        );
        await rate.click();
        await page.waitForURL("**/admin/rate-card");
        assert.equal(await page.locator(".bottom-dock").count(), 0);
      },
    );
    await scenario(
      "admin-mobile-sidebar",
      "admin",
      "/admin",
      async ({ page }) => {
        assert.equal(await page.locator(".bottom-dock").count(), 0);
        await page
          .getByRole("button", { name: "باز کردن منوی پنل", exact: true })
          .click();
        const dialog = page.getByRole("dialog", {
          name: "منوی مدیریت",
          exact: true,
        });
        await dialog.waitFor();
        await dialog
          .getByRole("button", { name: "مالی و خدمات", exact: true })
          .click();
        await dialog
          .getByRole("link", { name: "کارت‌های واریز", exact: true })
          .click();
        await page.waitForURL("**/admin/deposit-cards");
        await dialog.waitFor({ state: "detached" });
      },
      { width: 390, touch: true },
    );
    await scenario(
      "shared-header-back",
      "customer",
      "/app/new",
      async ({ page, writes }) => {
        const header = page.locator(".workspace-topbar");
        await header
          .getByRole("heading", { name: "درخواست جدید", exact: true })
          .waitFor();
        const back = header.getByRole("link", {
          name: "بازگشت به داشبورد",
          exact: true,
        });
        const backBox = await back.boundingBox(),
          brandBox = await header
            .locator(".workspace-header-identity")
            .boundingBox();
        assert.ok(
          backBox && brandBox && backBox.x >= brandBox.x + brandBox.width,
          "Back is immediately to the right of the brand",
        );
        await back.click();
        await page.waitForURL("**/app");
        await page
          .locator(".bottom-dock")
          .getByRole("link", { name: "کیف پول", exact: true })
          .click();
        await page
          .getByRole("link", { name: "شارژ کیف پول", exact: true })
          .click();
        await page
          .getByLabel("مبلغ شارژ (تومان)", { exact: true })
          .fill("۲۵۰۰۰۰");
        await page
          .getByRole("button", {
            name: "ادامه و نمایش کارت واریز",
            exact: true,
          })
          .click();
        await header
          .getByRole("button", { name: "بازگشت به مبلغ شارژ", exact: true })
          .click();
        assert.match(
          await page
            .getByLabel("مبلغ شارژ (تومان)", { exact: true })
            .inputValue(),
          /۲۵۰|250/,
        );
        await header
          .getByRole("link", { name: "بازگشت به کیف پول", exact: true })
          .click();
        await page.waitForURL("**/app/wallet");
        assert.equal(writes.length, 0);
      },
      { width: 390 },
    );
    await scenario(
      "landing-static-hero",
      null,
      "/",
      async ({ page }) => {
        const photo = page.locator(".af-hero-photo");
        await photo.getByRole("img").evaluate((image) => image.decode());
        assert.equal(await photo.getByRole("button").count(), 0);
        assert.equal(await page.locator(".af-header .af-brand img").count(), 1);
      },
      { width: 1440 },
    );
  } finally {
    await browser.close();
  }
  fs.writeFileSync(
    path.join(
      output,
      process.env.UI_INTERACTION_CASES
        ? "focused-interactions.json"
        : "interactions.json",
    ),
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
