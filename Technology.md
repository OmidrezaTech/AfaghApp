# Technology.md — فناوری‌های استفاده‌شده در آفاق‌اپ

این سند فهرست کامل تکنولوژی‌ها، کتابخانه‌ها و معماری پروژه **آفاق‌اپ** (پلتفرم اتصال مشتریان به اپراتورهای خدمات اداری) را توضیح می‌دهد.

---

## نمای کلی معماری

```
┌─────────────────┐   HTTP (proxy /api)    ┌──────────────────┐
│  Frontend       │ ─────────────────────▶ │  Backend (API)   │
│  Next.js :3000  │   WebSocket (socket.io)│  FastAPI :8000   │
└─────────────────┘ ◀───────────────────── └────────┬─────────┘
                                                    │
                                    ┌───────────────┴───────────────┐
                                    ▼                               ▼
                            ┌──────────────┐               ┌──────────────┐
                            │ PostgreSQL 16│               │   Redis 7    │
                            │  (دیتابیس)   │               │ (کش/OTP/RATE)│
                            └──────────────┘               └──────────────┘
```

- تمام درخواست‌های HTTP فرانت از همان دامنه فرانت (`/api/*`) پروکسی می‌شوند (بدون مشکل CORS).
- اتصال Real-Time با Socket.IO مستقیماً از مرورگر به پورت 8000 برقرار می‌شود.
- احراز هویت با **OTP + JWT** انجام می‌شود (بدون رمز عبور).

---

## فرانت‌اند

| فناوری | نسخه | کاربرد |
|---|---|---|
| **Next.js** | 14.2.15 | فریم‌ورک اصلی با App Router و مسیرهای role-based (`/admin`, `/app`, `/operator`, `/institute`, `/support`) |
| **React** | 18.3.1 | کتابخانه UI |
| **TypeScript** | 5.7.2 | تایپ‌سیفتی کل پروژه (`tsc --noEmit` در CI/بیلد) |
| **TailwindCSS** | 3.4.17 | استایل‌دهی utility-first با تم دارک/لایت (کلاس‌های معنایی مثل `card`, `btn-primary`, `input`) |
| **zustand** | 5.0.2 | مدیریت state سراسری + `persist` برای نگهداری توکن/کاربر در localStorage (کلید `afagh-auth` و `afagh_token`) |
| **socket.io-client** | 4.8.1 | اتصال Real-Time به بک‌اند (event ها + presence آنلاین/آفلاین) |
| **react-multi-date-picker** | 4.5.2 | تقویم شمسی ایرانی (کامپوننت `JalaliDatePicker`) |
| **react-date-object** | - | تبدیل تاریخ شمسی↔میلادی (`calendars/persian` + `locales/persian_fa`) |

### جزئیات فرانت

- **زبان و جهت**: فارسی، RTL کامل، فونت `BYekan` (fallback: Vazirmatn/Tahoma)
- **تاریخ شمسی**: نمایش تاریخ‌ها با `Intl` فارسی (`faDate`)؛ ورودی تاریخ با تقویم شمسی `react-multi-date-picker` و تبدیل به ISO میلادی برای فیلتر سرور (`jalaliToIso`)
- **لایه Real-Time سراسری** (`RealtimeLayer`): یک‌بار در Shell رندر می‌شود، event های Socket.IO را گوش می‌دهد و آن‌ها را به `CustomEvent` های window با پیشوند `afagh:*` منتشر می‌کند؛ صفحات لیست (سفارش‌ها، گفتگوها، کاربران، موسسات، پشتیبانی) با شنیدن همین event ها بدون reload به‌روز می‌شوند.
- **Proxies**: ‏`next.config.mjs` مسیرهای `/api/*` و `/uploads/*` را با متغیر `API_PROXY_TARGET` به بک‌اند می‌فرستد.
- **Docker**: بیلد چندمرحله‌ای (`deps → builder → runner`) با `next build` + `next start` — یعنی production mode (بدون کامپایل on-demand، لود صفحات در حد ده‌ها میلی‌ثانیه). یک target جداگانه `dev` برای HMR وجود دارد (سرویس `frontend-dev` با profile dev در docker-compose).

---

## بک‌اند

| فناوری | نسخه | کاربرد |
|---|---|---|
| **Python** | 3.12 | زبان سرور |
| **FastAPI** | ≥0.115 | فریم‌ورک API (async) |
| **uvicorn** | ≥0.34 | سرور ASGI |
| **SQLAlchemy 2 (async)** | ≥2.0.36 | ORM با `Mapped`/`mapped_column` و session های async |
| **asyncpg** | ≥0.31 | درایور PostgreSQL |
| **python-socketio** | ≥5.12 | سرور Socket.IO (async، asgi mode) با rooms |
| **Redis (redis-py)** | ≥5.2 | کش OTP، rate-limit ارسال کد، presence |
| **Pydantic / pydantic-settings** | 2.x | اعتبارسنجی ورودی و تنظیمات |
| **python-jose** | ≥3.3 | تولید/بررسی توکن JWT |
| **passlib[bcrypt]** | ≥1.7.4 | هش (برای فیلدهای حساس آینده) |
| **python-multipart** | - | آپلود فایل (چت/مدارک) |
| **aiofiles** | - | ذخیره غیرهمزمان فایل‌ها |
| **httpx** | - | کلاینت HTTP (ارسال SMS و ...) |

### جزئیات بک‌اند

- **احراز هویت**: ورود با شماره موبایل + کد OTP (در حالت DEBUG کد ثابت `12345`) → توکن JWT با `sub/role/status`؛ هدر `Authorization: Bearer`
- **پیامک**: سه ارائه‌دهنده پشتیبانی می‌شود — `mock` (پیش‌فرض، فقط لاگ)، `kavenegar` و **ملی پیامک** (وب‌سرویس REST روی `rest.payamak-panel.com`). ملی پیامک **غیرفعال** است و فقط از پنل مدیریت (تنظیمات) فعال می‌شود؛ مقادیر دیتابیس بر env اولویت دارند.
- **نقش‌ها**: `customer`, `operator`, `institute_manager`, `support`, `admin` + مجوزهای تفکیکی پشتیبان (`permissions`)
- **مهاجرت دیتابیس**: ماژول سبک `app/core/migrations.py` (idempotent، سازگار با SQLite و PostgreSQL) + `create_all` هنگام استارتاپ
- **چت**: پیام‌ها فقط اضافه می‌شوند (غیرقابل حذف/ویرایش) و برای ادمین/پشتیبان read-only قابل مشاهده‌اند
- **آپلودها**: در volume `uploads_data` و از مسیر `/uploads/*` سرو می‌شوند
- **یکی‌سازی Socket.IO با FastAPI**: `socketio.ASGIApp(sio, other_asgi_app=core_app, socketio_path="socket.io")`

---

## Real-Time (Socket.IO)

**Rooms:**

| Room | اعضا |
|---|---|
| `user:<id>` | همه سوکت‌های یک کاربر |
| `order:<id>` | طرفین سفارش (مشتری + اپراتور) هنگام باز کردن چت |
| `staff` | ادمین + پشتیبان‌ها (نظارت read-only) |
| `operators` | اپراتورها + مدیران موسسه |

**Event های اصلی:**

| Event | گیرنده | کاربرد |
|---|---|---|
| `order:new` | operators, staff | درخواست کار جدید |
| `order:status` / `order:paid` / `order:accepted` | order room, staff | تغییر وضعیت سفارش + سوییچ خودکار به چت |
| `message:new` | order room, staff | پیام جدید چت سفارش |
| `message:review` | order room, staff | نتیجه ریویو مدرک ضمیمه‌شده (بانک مدارک) توسط اپراتور |
| `support:new-message` | staff / کاربر | پیام جدید پشتیبانی |
| `wallet:charge-approved/rejected`, `settlement:paid/rejected` | user room | وضعیت کیف پول |
| `user:presence` | همه | آنلاین/آفلاین شدن |
| `institute:invited/invite-accepted/invite-rejected` | user / staff | دعوت به موسسه |
| `wallet:charge-new`, `settlement:new`, `ticket:new`, `complaint:new`, `verdict:needs-execution` | staff | رخدادهای نیازمند بررسی تیم |

**جریان به‌روزرسانی صفحات:**

```
Socket.IO event → RealtimeLayer → CustomEvent("afagh:<event>")
→ صفحات (addEventListener) → fetch مجدد یا بروزرسانی محلی state
```

---

## زیرساخت (Docker Compose)

| سرویس | ایمیج | پورت میزبان | توضیح |
|---|---|---|---|
| `frontend` | node:22-alpine (multi-stage) | 3000 → 3000 داخل کانتینر | production build |
| `backend` | python:3.12-slim | 8000 | FastAPI + Socket.IO |
| `postgres` | postgres:16-alpine | 5433 | دیتابیس اصلی (volume: `postgres_data`) |
| `redis` | redis:7-alpine | 6379 | کش OTP/Rate-limit (volume: `redis_data`) |
| `frontend-dev` | (profile: dev) | 3000 → 3000 داخل کانتینر | حالت توسعه با bind-mount و HMR |

### دستورهای پرکاربرد

```bash
docker compose up -d                                  # اجرای کل پروژه (production)
docker compose build frontend && docker compose up -d frontend   # اعمال تغییرات فرانت
docker compose --profile dev up frontend-dev          # حالت توسعه با HMR (پورت 3000)
npm run dev                                           # توسعه فرانت مستقیم روی ویندوز (پیشنهادی - HMR درست کار می‌کند)
docker compose logs -f backend                        # لاگ بک‌اند
```

> **نکته:** در Docker روی ویندوز، file-watcher از bind-mount عبور نمی‌کند؛ بنابراین HMR داخل کانتینر کار نمی‌کند. برای توسعه روزمره `npm run dev` را روی سیستم میزبان اجرا کنید؛ کانتینر production برای نمایش سرعت واقعی است.

---

## ساختار پوشه‌ها

```
AfaghApp/
├── frontend/                  # Next.js (App Router)
│   ├── src/app/               # صفحات بر اساس نقش: admin/ , app/ , operator/ , institute/ , support/
│   ├── src/components/        # Shell, RealtimeLayer, ChatBox, JalaliDatePicker, ...
│   ├── src/lib/               # api.ts, socket.ts, store.ts (zustand), types.ts
│   ├── Dockerfile             # multi-stage: deps → builder → runner (+ dev)
│   └── .dockerignore
├── backend/
│   ├── app/routers/           # auth, orders, chat, payments, wallet, support, admin, services, settings
│   ├── app/models/            # SQLAlchemy models (user, order, chat, payment, support, institute, ...)
│   ├── app/services/          # notify (Socket.IO), seed, sms, uploads, wallet
│   ├── app/realtime/          # socket_server.py (rooms و event ها)
│   ├── app/core/              # security (JWT), migrations, cache
│   └── Dockerfile
└── docker-compose.yml
```

---

## ملاحظات کارایی (بهینه‌سازی‌های اعمال‌شده)

1. **حذف کوئری‌های N+1**: لیست‌های سنگین (`/api/admin/conversations`, `/api/admin/institutes`, `/api/support/conversations`) با کوئری‌های دسته‌ای (batch) ساخته می‌شوند — کاربران با `IN`، آخرین پیام هر گفتگو با `MAX(id) GROUP BY` و شمارنده‌ها با `COUNT GROUP BY` — مجموعاً ~۵ کوئری به‌جای ۴×N.
2. **Production build فرانت**: جایگزینی `next dev` با `next build` + `next start` در داکر — اولین لود هر صفحه از چند ثانیه به ~۵۰ms رسید.
3. **رفتن به‌روزرسانی‌ها از polling به event**: صفحات ادمین/پشتیبانی به‌جای رفرش دوره‌ای، به event های Socket.IO گوش می‌دهند (polling فقط به‌عنوان پشتیبان ۶۰ ثانیه در صفحه پشتیبانی باقی مانده).
4. **ایندکس‌های دیتابیس**: کلیدهای خارجی، `orders.status`، `users.phone`، `conversations.order_id` (unique) و `messages.conversation_id` ایندکس شده‌اند.
5. **پروکسی همان‌دامنه API**: فرانت `/api/*` را از خودش پروکسی می‌کند (بدون round-trip اضافه CORS preflight برای درخواست‌های ساده).
