/* Browser review with synthetic API fixtures: never sends mutations to a real backend.
 * Run against the local dev server with Playwright available (or PLAYWRIGHT_PATH).
 * The temporary fixture server requires port 8000 to be free.
 */
const { chromium } = require(process.env.PLAYWRIGHT_PATH || "playwright");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const output = path.resolve(__dirname, "../.ui-review");
fs.mkdirSync(output, { recursive: true });
const stamp = "2026-10-05T08:30:00Z";
const user = {
  id: 1,
  fullName: "سارا احمدی",
  phone: "09121112233",
  role: "customer",
  status: "active",
  isOnline: true,
  avgRating: 4.8,
  ratingCount: 32,
  profileComplete: true,
  permissions: Object.fromEntries(
    [
      "dashboard",
      "chats",
      "users",
      "orders",
      "finance",
      "complaints",
      "arbitration",
      "services",
      "institutes",
      "staff",
      "content",
      "deposit_cards",
      "settings",
    ].map((key) => [key, true]),
  ),
  nationalId: "0012345678",
  sheba: "IR000000000000000000000000",
  address: "تهران، خیابان ولیعصر",
  postalCode: "1234567890",
  email: "sara@example.com",
  birthDate: "1373/02/10",
  instituteId: null,
  avatarUrl: null,
  createdAt: stamp,
  updatedAt: stamp,
};
const users = Array.from({ length: 27 }, (_, i) => ({
  ...user,
  id: i + 1,
  fullName: ["سارا احمدی", "علی رضایی", "مریم محمدی", "حسین کریمی"][i % 4],
  role: ["customer", "operator", "institute_manager"][i % 3],
  status: i % 7 === 0 ? "pending" : "active",
  isOnline: i % 2 === 0,
}));
const services = [
  "خدمات خودرو",
  "امور مالیاتی",
  "خدمات هویتی",
  "خدمات بیمه",
].map((name, i) => ({
  id: i + 1,
  name,
  slug: `service-${i + 1}`,
  description: "انجام و پیگیری خدمات اداری از طریق گفتگوی اختصاصی با اپراتور.",
  isActive: true,
  sortOrder: i,
  items: [
    {
      id: i + 1,
      name: [
        "استعلام خلافی خودرو",
        "ثبت اظهارنامه",
        "استعلام هویتی",
        "پیگیری بیمه",
      ][i],
      price: 150000 + i * 50000,
      basePrice: 150000 + i * 50000,
      isActive: true,
      description: "",
      sortOrder: 0,
    },
  ],
}));
const orders = Array.from({ length: 25 }, (_, i) => ({
  id: i + 1,
  customerId: 1,
  operatorId: i % 4 === 1 ? null : 2,
  categoryName: services[i % 4].name,
  serviceTypeId: (i % 4) + 1,
  serviceTypeName: services[i % 4].name,
  title: services[i % 4].items[0].name,
  description: "لطفاً درخواست را بررسی و نتیجه را در همین گفتگو ارسال کنید.",
  status: ["in_progress", "created", "invoiced", "completed", "delivered"][
    i % 5
  ],
  amount: 250000,
  commission: 25000,
  operatorAmount: 225000,
  rating: 5,
  createdAt: stamp,
  updatedAt: stamp,
  lastMessage: [
    "مدارک دریافت شد. درخواست در حال بررسی است.",
    "در انتظار پذیرش اپراتور",
    "فاکتور درخواست برای بررسی شما آماده است.",
    "نتیجهٔ کار در گفتگو در دسترس است.",
    "لطفاً نتیجهٔ درخواست را بررسی کنید.",
  ][i % 5],
  lastMessageAt: stamp,
  lastMessageSenderId: 2,
  customerName: user.fullName,
  operatorName: "علی رضایی",
  customerOnline: true,
  operatorOnline: true,
  attachmentUrl: null,
  location: null,
  invoice: {
    id: 1,
    amount: 250000,
    commission: 25000,
    operatorAmount: 225000,
    note: "",
    status: "issued",
    items: [
      {
        id: 1,
        serviceItemId: 1,
        title: "استعلام خلافی خودرو",
        quantity: 1,
        unitPrice: 250000,
        total: 250000,
      },
    ],
  },
}));
const messages = [
  {
    id: 1,
    conversationId: 1,
    senderId: 2,
    senderRole: "staff",
    body: "سلام، مدارک شما دریافت شد. درخواست در حال بررسی است.",
    title: null,
    meta: null,
    fileUrl: null,
    fileName: null,
    kind: "text",
    createdAt: stamp,
  },
  {
    id: 2,
    conversationId: 1,
    senderId: 1,
    senderRole: "user",
    body: "ممنون، لطفاً نتیجه را همین‌جا اعلام کنید.",
    title: null,
    meta: null,
    fileUrl: null,
    fileName: null,
    kind: "text",
    createdAt: stamp,
  },
];
const transactions = [
  {
    id: 1,
    kind: "wallet_charge",
    amount: 500000,
    description: "شارژ کیف پول",
    orderId: null,
    createdAt: stamp,
  },
  {
    id: 2,
    kind: "wallet_payment",
    amount: 250000,
    description: "پرداخت هزینه سفارش",
    orderId: 1,
    createdAt: stamp,
  },
];
const vaultItem = {
  id: 1,
  groupName: "اطلاعات هویتی",
  label: "کد ملی",
  value: "0012345678",
  fileUrl: null,
  fileName: null,
  kind: "info",
  isShared: false,
  updatedAt: stamp,
};
const post = {
  id: 1,
  title: "راهنمای انجام خدمات اداری آنلاین",
  slug: "online-services",
  excerpt: "چگونه مدارک و درخواست‌های خود را در یک فضای امن مدیریت کنید.",
  category: "راهنما",
  categorySlug: "guide",
  authorName: "تیم آفاق",
  coverImage: null,
  seoTitle: "",
  seoDescription: "",
  isPublished: true,
  publishedAt: stamp,
  updatedAt: stamp,
  createdAt: stamp,
  body: "## شروع یک سفارش\nخدمت موردنظر را انتخاب کنید و مدارک را در گفتگوی اختصاصی بفرستید.\n## پیگیری نتیجه\nوضعیت سفارش را در فضای کار دنبال کنید.",
};
const settings = {
  operator_commission_percent: { value: "10", label: "کمیسیون اپراتور" },
  institute_commission_percent: { value: "8", label: "کمیسیون مؤسسه" },
  support_phone: { value: "021-12345678", label: "تلفن پشتیبانی" },
  app_title: { value: "آفاق‌اپ", label: "عنوان سایت" },
  melipayamak_enabled: { value: "false", label: "ارسال پیامک ملی فعال است؟" },
  melipayamak_user: { value: "", label: "نام کاربری ملی پیامک" },
  melipayamak_password: { value: "", label: "رمز ملی پیامک" },
  melipayamak_sender: { value: "", label: "شماره فرستنده ملی پیامک" },
};
const stats = {
  total: 25,
  byStatus: { completed: 18, in_progress: 5, cancelled: 2 },
  byCategory: [
    { name: "خدمات خودرو", total: 18, completed: 15, earned: 3000000 },
    { name: "امور مالیاتی", total: 7, completed: 3, earned: 500000 },
  ],
  monthly: [
    { month: "2026-05", count: 3, earned: 500000 },
    { month: "2026-06", count: 5, earned: 700000 },
    { month: "2026-07", count: 4, earned: 600000 },
    { month: "2026-08", count: 7, earned: 1200000 },
    { month: "2026-09", count: 6, earned: 800000 },
  ],
  avgRating: 4.8,
  ratingCount: 32,
};
const complaint = {
  id: 1,
  orderId: 1,
  orderTitle: orders[0].title,
  orderStatus: "disputed",
  orderAmount: 250000,
  operatorAmount: 225000,
  commission: 25000,
  reason: "نتیجه درخواست نیاز به بررسی مجدد دارد.",
  status: "open",
  statusFa: "باز",
  filedBy: 1,
  filedById: 1,
  filedByName: user.fullName,
  filedByRole: "customer",
  filedByPhone: user.phone,
  againstUserId: 2,
  againstName: "علی رضایی",
  againstRole: "operator",
  againstPhone: "09120000002",
  customerId: 1,
  customerName: user.fullName,
  customerPhone: user.phone,
  operatorId: 2,
  operatorName: "علی رضایی",
  operatorPhone: "09120000002",
  defenseText: null,
  defenseByName: null,
  defenseAt: null,
  defenseLocked: false,
  verdict: null,
  outcome: null,
  outcomeFa: null,
  decidedByName: null,
  decidedAt: null,
  messageCount: 2,
  createdAt: stamp,
  iAm: "filer",
  canDefend: false,
};
const unknown = new Set();
function fixture(url, current = user) {
  const p = new URL(url, "http://localhost").pathname;
  if (p === "/api/setup/status") return { setupRequired: false };
  if (p === "/api/admin/staff/permissions-catalog")
    return {
      groups: [
        {
          key: "work",
          label: "مدیریت فضای کار",
          hint: "دسترسی‌های فضای کار",
          items: Object.keys(user.permissions).map((key) => ({
            key,
            label: key,
            desc: "دسترسی آزمایشی",
          })),
        },
      ],
      allKeys: Object.keys(user.permissions),
    };
  if (p === "/api/admin/staff")
    return [
      {
        ...user,
        id: 3,
        role: "support",
        roleLabel: "کارمند",
        effectivePermissions: user.permissions,
        permissionCount: Object.keys(user.permissions).length,
        permissions: { support: true, complaints: true },
        status: "active",
      },
    ];
  if (p === "/api/admin/institutes")
    return [
      {
        id: 1,
        name: "مؤسسه خدمات اداری آفاق",
        status: "active",
        managerName: user.fullName,
        managerPhone: user.phone,
        memberCount: 3,
        foundedAt: "1399/01/01",
        owners: [user.fullName],
        capacity: 5,
        description: "ارائه خدمات اداری آنلاین",
        sheba: user.sheba,
        ownershipDocUrl: null,
        licenseDocUrl: null,
        createdAt: stamp,
      },
    ];
  if (
    p === "/api/complaints" ||
    p === "/api/support/complaints" ||
    p === "/api/admin/arbitration"
  )
    return [complaint];
  if (p === "/api/admin/announcements")
    return [
      {
        id: 1,
        title: "زمان پاسخ‌گویی پشتیبانی",
        body: "درخواست‌های شما در روزهای کاری بررسی می‌شود.",
        level: "info",
        link: "/support-center",
        linkLabel: "پشتیبانی",
        isPublished: true,
        isPublic: false,
        createdAt: stamp,
        publishedAt: stamp,
      },
    ];
  if (p === "/api/wallet/charges/pending")
    return [
      {
        id: 1,
        userId: 1,
        userName: user.fullName,
        userPhone: user.phone,
        amount: 500000,
        receiptUrl: "/afagh-logo.png",
        createdAt: stamp,
      },
    ];
  if (p === "/api/deposit-cards")
    return [
      {
        id: 1,
        title: "کارت اصلی",
        cardNumber: "6037997599999999",
        maskedNumber: "60379975****9999",
        holder: "آفاق‌اپ",
        sheba: "IR000000000000000000000001",
        bankName: "بانک ملت",
        note: "برای واریز بیش از ۱۰ میلیون",
        isActive: true,
        sortOrder: 0,
      },
    ];
  if (p === "/api/wallet/settlements/pending")
    return [
      {
        id: 1,
        userId: 2,
        userName: "علی رضایی",
        amount: 750000,
        sheba: user.sheba,
        status: "pending",
        createdAt: stamp,
      },
    ];
  if (p === "/api/auth/me" || p === "/api/users/me") return current;
  if (p === "/api/auth/request-otp") return { ok: true, devCode: "12345" };
  if (p === "/api/auth/verify-otp")
    return {
      token: "ui-review",
      user: current,
      created: false,
      needsAdminApproval: false,
    };
  if (p === "/api/content/site")
    return {
      siteName: "آفاق‌اپ",
      tagline: "خدمات اداری، ساده‌تر",
      description:
        "از ثبت درخواست تا دریافت نتیجه، خدمات اداری شما آنلاین، شفاف و قابل پیگیری انجام می‌شود.",
      phone: "02112345678",
      email: "hello@example.com",
      address: "تهران",
      categories: [],
    };
  if (p === "/api/content/stats")
    return {
      customers: 240,
      operators: 32,
      institutes: 8,
      orders: 1240,
      ordersDone: 980,
      services: 4,
      serviceItems: 4,
      conversations: 1240,
      avgRating: 4.8,
      ratingCount: 320,
    };
  if (p === "/api/content/services") return services;
  if (p.startsWith("/api/content/services/"))
    return services.find((s) => s.slug === p.split("/").pop()) || null;
  if (p === "/api/content/announcements" || p === "/api/admin/announcements")
    return [];
  if (p === "/api/blog/categories" || p === "/api/admin/blog/categories")
    return [
      {
        id: 1,
        name: "راهنما",
        slug: "guide",
        description: "راهنمای خدمات",
        count: 1,
        publishedCount: 1,
        isActive: true,
        sortOrder: 0,
      },
    ];
  if (p === "/api/blog" || p === "/api/admin/blog") return [post];
  if (p.startsWith("/api/blog/") || p.match(/^\/api\/admin\/blog\/\d+$/))
    return post;
  if (p === "/api/admin/dashboard")
    return {
      users: {
        total: 320,
        customers: 240,
        operators: 72,
        institutes: 8,
        onlineOperators: 12,
        activeOperators: 60,
      },
      orders: { active: 24, completed: 980 },
      money: {
        escrow: 4850000,
        commission: 12450000,
        pendingSettlements: 750000,
      },
      alerts: {
        pendingCharges: 3,
        pendingReceipts: 2,
        openComplaints: 1,
        openTickets: 5,
      },
    };
  if (p === "/api/admin/users") {
    const params = new URL(url, "http://localhost").searchParams;
    return users.filter(
      (u) =>
        (!params.get("role") || u.role === params.get("role")) &&
        (!params.get("status") || u.status === params.get("status")) &&
        (!params.get("search") ||
          `${u.fullName} ${u.phone}`.includes(params.get("search"))),
    );
  }
  if (p.match(/^\/api\/admin\/users\/\d+$/))
    return {
      ...users[0],
      walletBalance: 250000,
      instituteName: null,
      activity: { orders, transactions, supportChats: [], walletCharges: [] },
    };
  if (p.includes("/vault"))
    return {
      user: users[0],
      items: [vaultItem],
      groups: [{ name: vaultItem.groupName, count: 1, items: [vaultItem] }],
    };
  if (p === "/api/services/admin/types") return services;
  if (p === "/api/admin/conversations")
    return orders.slice(0, 3).map((o) => ({
      id: o.id,
      orderId: o.id,
      customerId: 1,
      operatorId: 2,
      orderTitle: o.title,
      orderStatus: o.status,
      customerName: user.fullName,
      customerPhone: user.phone,
      customerOnline: true,
      operatorName: "علی رضایی",
      operatorPhone: "09120000002",
      operatorOnline: true,
      startedAt: stamp,
      lastMessageAt: stamp,
      lastMessageBody: messages[0].body,
      messageCount: 2,
      isClosed: false,
    }));
  if (p === "/api/support/conversations" || p === "/api/support/requests")
    return [
      {
        id: 1,
        userId: 1,
        userName: user.fullName,
        userPhone: user.phone,
        userRole: "customer",
        title: "راهنمایی سفارش",
        status: "open",
        lastMessage: messages[0].body,
        lastMessageAt: stamp,
        hasUnread: true,
      },
    ];
  if (
    p === "/api/orders/service-catalog" ||
    p === "/api/services" ||
    p === "/api/services/admin"
  )
    return services;
  if (p.startsWith("/api/services/admin/types/")) return services[0];
  if (p.endsWith("/stats") && p !== "/api/content/stats") return stats;
  if (
    p === "/api/admin/orders" ||
    p === "/api/orders/mine" ||
    p === "/api/orders/institute" ||
    p === "/api/users/institute/worklog"
  )
    return orders;
  if (p === "/api/orders/available")
    return orders.filter((order) => order.status === "created");
  if (p.endsWith("/chat") || p.endsWith("/messages")) return messages;
  if (p.match(/^\/api\/orders\/\d+\/participants$/)) {
    const order =
      orders.find((item) => item.id === Number(p.split("/")[3])) || orders[0];
    return {
      side: current.role === "customer" ? "customer" : "operator",
      counterpart: {
        name: "علی رضایی",
        memberSince: stamp,
        rating: 4.8,
        ratingCount: 12,
        bio: "همراه شما در انجام خدمات اداری",
        completedJobs: 42,
      },
      order: {
        title: order.title,
        serviceTypeName: order.serviceTypeName,
        description: order.description,
        location: order.location,
        status: order.status,
        requestedAt: stamp,
        updatedAt: stamp,
      },
    };
  }
  if (p.match(/^\/api\/orders\/\d+$/))
    return (
      orders.find((order) => order.id === Number(p.split("/").pop())) ||
      orders[0]
    );
  if (p === "/api/orders") return orders[0];
  if (p === "/api/wallet")
    return {
      role: current.role,
      balance: 1250000,
      sheba: current.sheba,
      hasPendingSettlement: false,
      pendingSettlementAmount: 0,
      transactions,
    };
  if (p === "/api/settings" || p === "/api/settings/all") return settings;
  if (p === "/api/settings/sms/melipayamak/status") return { debugMode: true };
  if (p === "/api/users/team") return users.slice(0, 3);
  if (p === "/api/users/my-institute") return null;
  if (p === "/api/users/me/online") return { ok: true, isOnline: true };
  if (p === "/api/users/institute/reports")
    return {
      employees: [
        {
          operatorId: 2,
          name: "علی رضایی",
          orders: 25,
          completed: 18,
          earned: 3500000,
          leaveDays: 1,
        },
      ],
      services: stats.byCategory.map((item) => ({
        ...item,
        count: item.total,
      })),
      finance: {
        invoiced: 4500000,
        commission: 500000,
        operatorEarned: 3500000,
        completed: 18,
        cancelled: 2,
        disputed: 0,
      },
      series: [],
    };
  if (p.endsWith("/contract")) return null;
  if (p === "/api/support/conversation") return { id: 1, status: "open" };
  if (
    p.includes("pending") ||
    p.includes("complaint") ||
    p.includes("arbitration") ||
    p.includes("invites") ||
    p.includes("attendance") ||
    p.includes("settlements") ||
    p.includes("charges") ||
    p === "/api/admin/staff" ||
    p === "/api/admin/institutes" ||
    p === "/api/admin/chats" ||
    p === "/api/support/conversations"
  )
    return [];
  if (p === "/socket.io/") return [];
  unknown.add(p);
  return [];
}

async function main() {
  const server = http.createServer((req, res) => {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify(fixture(req.url)));
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(
      Number(process.env.UI_REVIEW_FIXTURE_PORT || 8000),
      "127.0.0.1",
      resolve,
    );
  });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const results = [];
  try {
    const cases = [
      ["public", "/", null],
      ["about", "/about", null],
      ["contact", "/contact", null],
      ["services", "/services", null],
      ["service", "/services/service-1", null],
      ["pricing", "/services/price", null],
      ["blog", "/blog", null],
      ["blog-category", "/blog/category/guide", null],
      ["article", "/blog/online-services", null],
      ["login", "/login", null],
      ["register", "/register-operator", null],
      ["not-found", "/missing-review-page", null],
      ["admin-dashboard", "/admin", "admin"],
      ["admin-announcements", "/admin/announcements", "admin"],
      ["admin-arbitration", "/admin/arbitration", "admin"],
      ["admin-blog", "/admin/blog", "admin"],
      ["admin-blog-categories", "/admin/blog/categories", "admin"],
      ["admin-blog-new", "/admin/blog/new", "admin"],
      ["admin-blog-edit", "/admin/blog/1", "admin"],
      ["admin-chats", "/admin/chats", "admin"],
      ["admin-institutes", "/admin/institutes", "admin"],
      ["admin-orders", "/admin/orders", "admin"],
      ["admin-payments", "/admin/payments", "admin"],
      ["admin-rates", "/admin/rate-card", "admin"],
      ["admin-rate-detail", "/admin/rate-card/1", "admin"],
      ["admin-settings", "/admin/settings", "admin"],
      ["admin-staff", "/admin/staff", "admin"],
      ["admin-users", "/admin/users", "admin"],
      ["admin-user-detail", "/admin/users/1", "admin"],
      ["admin-user-vault", "/admin/users/1/vault", "admin"],
      ["customer", "/app", "customer"],
      ["complaints", "/app/complaints", "customer"],
      ["history", "/app/history", "customer"],
      ["new-order", "/app/new", "customer"],
      ["order", "/app/orders/1", "customer"],
      ["vault", "/app/vault", "customer"],
      ["wallet", "/app/wallet", "customer"],
      ["wallet-charge", "/app/wallet/charge", "customer"],
      ["profile", "/profile", "customer"],
      ["support-center", "/support-center", "customer"],
      ["operator", "/operator", "operator"],
      ["operator-jobs", "/operator/jobs", "operator"],
      ["operator-wallet", "/operator/wallet", "operator"],
      ["operator-complaints", "/operator/complaints", "operator"],
      ["institute", "/institute", "institute_manager"],
      ["institute-team", "/institute/team", "institute_manager"],
      ["institute-complaints", "/institute/complaints", "institute_manager"],
      ["support", "/support", "support"],
      ["support-complaints", "/support/complaints", "support"],
      ["pending", "/pending", "operator"],
    ];
    const critical = new Set([
      "public",
      "admin-dashboard",
      "admin-users",
      "order",
      "wallet",
      "institute-team",
      "customer",
      "new-order",
      "services",
      "login",
    ]);
    for (const [width, mode] of [
      [1440, "light"],
      [390, "light"],
      [768, "light"],
      [1024, "light"],
      [360, "light"],
      [1440, "dark"],
      [390, "dark"],
    ]) {
      for (const [name, url, role] of cases) {
        if (process.env.UI_REVIEW_AUTH_ONLY && !role) continue;
        if (
          process.env.UI_REVIEW_CASES &&
          !process.env.UI_REVIEW_CASES.split(",").includes(name)
        )
          continue;
        if (
          (mode === "dark" || ![1440, 390].includes(width)) &&
          !critical.has(name)
        )
          continue;
        const current = {
          ...user,
          role: role || "customer",
          id: role === "operator" ? 2 : 1,
          instituteId: role === "institute_manager" ? 1 : null,
          status: name === "pending" ? "pending" : "active",
        };
        const ctx = await browser.newContext({
          viewport: { width, height: 900 },
          locale: "fa-IR",
          reducedMotion: "reduce",
        });
        await ctx.addInitScript(
          (mode) => localStorage.setItem("afagh-theme", mode),
          mode,
        );
        if (role)
          await ctx.addInitScript(
            ({ current }) => {
              localStorage.setItem(
                "afagh-auth",
                JSON.stringify({
                  state: { token: "ui-review", user: current },
                  version: 0,
                }),
              );
              localStorage.setItem("afagh_token", "ui-review");
            },
            { current },
          );
        await ctx.route("**/socket.io/**", (route) => route.abort());
        await ctx.route("**/api/**", (route) =>
          route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify(fixture(route.request().url(), current)),
          }),
        );
        const page = await ctx.newPage();
        const errors = [];
        page.on("pageerror", (error) => errors.push(error.message));
        await page.goto(
          `${process.env.UI_REVIEW_BASE_URL || "http://127.0.0.1:3000"}${url}`,
          {
            waitUntil: "domcontentloaded",
            timeout: 60000,
          },
        );
        await page.evaluate(() => document.fonts.ready);
        await page
          .locator('[aria-label="در حال آماده‌سازی آفاق"]')
          .waitFor({ state: "detached", timeout: 30000 });
        if (role && name !== "pending") {
          await page.locator("#main-content").waitFor({ timeout: 30000 });
          await page
            .locator('#main-content [role="status"][aria-live="polite"]')
            .waitFor({ state: "detached", timeout: 30000 });
        }
        await page.waitForTimeout(1100);
        const state = await page.evaluate(() => ({
          overflow: document.documentElement.scrollWidth > innerWidth + 1,
          direction: getComputedStyle(document.documentElement).direction,
          heading: document.querySelector("h1")?.textContent?.trim(),
          body: document.body.innerText.slice(0, 200),
          unnamedButtons: Array.from(document.querySelectorAll("button"))
            .filter(
              (b) =>
                b.getClientRects().length &&
                !b.innerText.trim() &&
                !b.getAttribute("aria-label") &&
                !b.getAttribute("title"),
            )
            .map((b) => b.outerHTML.slice(0, 200)),
          unnamedFields: Array.from(
            document.querySelectorAll("input,select,textarea"),
          )
            .filter(
              (e) =>
                e.type !== "hidden" &&
                e.getClientRects().length &&
                !e.labels?.length &&
                !e.getAttribute("aria-label") &&
                !e.getAttribute("aria-labelledby"),
            )
            .map((e) => e.outerHTML.slice(0, 200)),
        }));
        await page.screenshot({
          path: path.join(
            output,
            `${name}-${width}${mode === "dark" ? "-dark" : ""}.png`,
          ),
        });
        results.push({ name, width, mode, ...state, errors });
        console.log(
          `${name} ${width} ${mode}: ${state.overflow ? "OVERFLOW" : "ok"} ${errors.length ? errors.join(" | ") : ""}`,
        );
        await ctx.close();
      }
    }
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
  fs.writeFileSync(
    path.join(
      output,
      process.env.UI_REVIEW_CASES ? "focused-report.json" : "report.json",
    ),
    JSON.stringify({ results, unhandledFixtures: [...unknown] }, null, 2),
  );
  assert.equal(
    results.filter(
      (result) =>
        result.overflow ||
        result.errors.length ||
        result.direction !== "rtl" ||
        result.unnamedButtons.length ||
        result.unnamedFields.length,
    ).length,
    0,
    "Review layout/runtime failures in .ui-review/report.json",
  );
}
module.exports = { fixture, user };
if (require.main === module)
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
