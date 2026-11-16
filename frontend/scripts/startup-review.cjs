/* Hold setup responses to verify public paint and account/installation gating.
 * All browser API requests use fixtures; this script makes no backend writes. */
const { chromium } = require(process.env.PLAYWRIGHT_PATH || "playwright");
const { fixture } = require("./ui-review.cjs");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const base = process.env.UI_REVIEW_BASE_URL || "http://127.0.0.1:3001";
const baseline = !!process.env.STARTUP_BASELINE;
const output = path.resolve(__dirname, "../.ui-review");

(async () => {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const results = [];
  async function check(name, url, run) {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      reducedMotion: "reduce",
    });
    await context.addInitScript(() =>
      localStorage.setItem("afagh-theme", "light"),
    );
    await context.route("**/api/**", (route) =>
      route.fulfill({
        status: route.request().method() === "GET" ? 200 : 405,
        contentType: "application/json",
        body: JSON.stringify(fixture(route.request().url())),
      }),
    );
    let release, observed;
    const response = new Promise((resolve) => {
      release = resolve;
    });
    const requested = new Promise((resolve) => {
      observed = resolve;
    });
    await context.route("**/api/setup/status", async (route) => {
      observed();
      const setupRequired = await response;
      await route
        .fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ setupRequired }),
        })
        .catch(() => {});
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.setDefaultTimeout(15000);
    try {
      await page.goto(base + url, { waitUntil: "domcontentloaded" });
      await requested;
      await page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          ),
      );
      await run({ page, release });
      assert.deepEqual(errors, []);
      results.push({ name, passed: true });
      console.log(name + ": passed");
    } finally {
      release(false);
      await context.close();
    }
  }
  try {
    await check(
      "public-content-during-setup-check",
      "/",
      async ({ page, release }) => {
        const hero = page.locator(".home-hero h1");
        await hero.waitFor();
        const uncovered = await hero.evaluate((node) => {
          const rect = node.getBoundingClientRect();
          const hit = document.elementFromPoint(
            rect.x + rect.width / 2,
            rect.y + rect.height / 2,
          );
          return hit === node || node.contains(hit);
        });
        assert.equal(
          uncovered,
          !baseline,
          "Public content can paint before the setup response",
        );
        assert.equal(
          await page
            .getByLabel("در حال آماده‌سازی آفاق", { exact: true })
            .isVisible(),
          baseline,
        );
        release(false);
        await page
          .getByLabel("در حال آماده‌سازی آفاق", { exact: true })
          .waitFor({ state: "detached" });
        await page.locator("#faq summary").first().click();
        assert.equal(
          await page.locator("#faq details").first().getAttribute("open"),
          "",
        );
      },
    );
    if (!baseline) {
      await check(
        "account-route-still-waits",
        "/login",
        async ({ page, release }) => {
          const gate = page.getByLabel("در حال آماده‌سازی آفاق", {
            exact: true,
          });
          await gate.waitFor();
          release(false);
          await gate.waitFor({ state: "detached" });
          await page
            .getByLabel("شماره موبایل", { exact: true })
            .fill("09000000001");
        },
      );
      await check(
        "unfinished-setup-still-redirects",
        "/",
        async ({ page, release }) => {
          release(true);
          await page.waitForURL("**/setup");
        },
      );
      const serverContext = await browser.newContext({
        javaScriptEnabled: false,
        reducedMotion: "reduce",
      });
      try {
        const serverPage = await serverContext.newPage();
        await serverPage.goto(base + "/", { waitUntil: "domcontentloaded" });
        await serverPage
          .getByRole("heading", {
            name: "پیگیری کنید، بدون سردرگمی.",
            exact: true,
          })
          .waitFor();
        assert.equal(
          await serverPage.locator(".home-role-grid article").count(),
          3,
        );
        assert.equal(
          await serverPage
            .getByLabel("در حال آماده‌سازی آفاق", { exact: true })
            .count(),
          0,
        );
        await serverPage.locator("#faq summary").first().click();
        assert.equal(
          await serverPage.locator("#faq details").first().getAttribute("open"),
          "",
        );
        results.push({
          name: "static-content-without-client-javascript",
          passed: true,
        });
        console.log("static-content-without-client-javascript: passed");
      } finally {
        await serverContext.close();
      }
    }
  } finally {
    await browser.close();
  }
  fs.writeFileSync(
    path.join(output, baseline ? "startup-baseline.json" : "startup.json"),
    JSON.stringify(results, null, 2),
  );
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
