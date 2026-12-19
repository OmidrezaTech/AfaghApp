# Feature Parity Matrix

مبنا شاخهٔ `main` در `77038e6` و فهرست `page.tsx`های `frontend/src/app` است. ستون مسیر موبایل برای ردیف‌های «در انتظار» مقصد برنامه‌ریزی‌شده است.

از ۵۱ مسیر کاربری، ۴۹ مسیر صفحهٔ بومی متناظر دارند (۹۶٫۱٪ پوشش مسیر). این شمارش جزئیات ریزخدمت را که از پارامتر `item` در مسیر بومی دسته باز می‌شود دربرمی‌گیرد. هم‌ارزی قابلیت‌های هر مسیر و پذیرش روی گوشی جداگانه در ردیف‌ها و گزارش آزمون ثبت شده‌اند.

| Web Route | Mobile Route | Feature | API Endpoint | User Role | Required Permission | Offline Capability | Implementation Status | Test Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/services` | `/services` | کاتالوگ، جست‌وجو، تعرفه | /api/content/services | عمومی | — | OFFLINE_READ | قابلیت محوری در کد | قرارداد منتخب روی میزبان؛ اندروید اجرا نشده |
| `/services/[slug]` | `/services/[slug]` | جزئیات دسته و ریزخدمت، تصویر، تعرفه و شروع ثبت سفارش | /api/content/services/{slug} | عمومی | — | OFFLINE_READ | قابلیت محوری در کد | قرارداد زنده و ایزوله بررسی شد |
| `/services/[slug]/[item]` | `/services/[slug]?item={id}` | جزئیات ریزخدمت، تعرفه و ادامهٔ انتخاب بعد از OTP | /api/content/services/{slug} | عمومی | — | OFFLINE_READ | صفحهٔ بومی داخلی. پیوند HTTPS هم‌ساخت با وب در انتظار | آزمون رابط و قرارداد زنده و ایزوله موفق |
| `/blog` | `/blog` | فهرست مقاله و دسته‌ها | /api/blog، /api/blog/categories | عمومی | — | OFFLINE_READ | قابلیت محوری در کد | قرارداد منتخب روی میزبان؛ اندروید اجرا نشده |
| `/blog/[slug]` | `/blog/[slug]` | متن و لینک مقاله، نوشته‌های مرتبط | /api/blog/{slug}، /api/blog | عمومی | — | OFFLINE_READ | قابلیت محوری در کد | قرارداد منتخب روی میزبان؛ اندروید اجرا نشده |
| `/blog/category/[slug]` | `/blog/category/[slug]` | فهرست مقاله دسته | /api/blog/categories، /api/blog?category={name} | عمومی | — | OFFLINE_READ | قابلیت محوری در کد | قرارداد منتخب روی میزبان؛ اندروید اجرا نشده |
| `/announcements` | `/announcements` | اطلاعیه، زمان‌بندی و لینک منبع | /api/content/announcements | عمومی | — | OFFLINE_READ | قابلیت محوری در کد | قرارداد منتخب روی میزبان؛ اندروید اجرا نشده |
| `/about` | `/about` | درباره پلتفرم | /api/content/site، /api/content/stats | عمومی | — | OFFLINE_READ | جزئی | قرارداد منتخب روی میزبان؛ اندروید اجرا نشده |
| `/contact` | `/contact` | کانال‌های تماس | /api/content/site | عمومی | — | OFFLINE_READ | قابلیت محوری در کد | قرارداد منتخب روی میزبان؛ اندروید اجرا نشده |
| `/faq` | `/faq` | سؤال‌های متداول دربارهٔ ثبت و پیگیری | /api/content/landing و محتوای پیش‌فرض وب | عمومی | — | — | در انتظار. در بررسی زنده، انتشار API مقدار `null` داشت و وب محتوای داخلی خود را نمایش داد | API فقط خواندنی بررسی شد |
| `/login` | `/login` | ورود OTP، احراز نقش | /api/auth/request-otp، /api/auth/verify-otp، /api/auth/me | مهمان | — | ONLINE_ONLY | قابلیت محوری در کد | قرارداد منتخب روی میزبان؛ اندروید اجرا نشده |
| `/register-operator` | `/register-operator` | فرم عضویت اپراتور و ارسال مدارک | /api/auth/request-otp، /api/auth/verify-otp، /api/auth/register-operator | مهمان/دارنده توکن OTP | بدون نمایش در منوی عمومی | ONLINE_ONLY | در انتظار | اندروید اجرا نشده |
| `/pending` | `/pending` | وضعیت بررسی حساب | /api/auth/me | دارنده نشست | حساب pending یا rejected | ONLINE_ONLY | قابلیت محوری در کد | اندروید اجرا نشده |
| `/profile` | `/profile` | مشاهده، ویرایش پروفایل، مدارک، دعوت مؤسسه و اعلان | /api/users/me، /api/users/my-institute، /api/users/institute/invites، /api/users/me/avatar، /api/users/institute/join، /api/users/institute، /api/users/institute/invites/{id}/respond?accept={id}، /api/notifications/push-subscriptions، /api/users/me/stats، /api/users/me/documents | کاربر | حساب جاری | ONLINE_ONLY | جزئی | قرارداد منتخب روی میزبان؛ اندروید اجرا نشده |
| `/app` | `/customer` | داشبورد، درخواست جاری و گفتگو | /api/orders/mine | مشتری | مالک سفارش | OFFLINE_READ | جزئی | اندروید اجرا نشده |
| `/app/new` | `/customer/new` | ادامهٔ همان خدمت پس از OTP، تکمیل پروفایل، ثبت بدون پیوست، پیش‌نویس و باز کردن سفارش تأییدشده | /api/orders/service-catalog، PATCH /api/users/me، POST /api/mobile/outbox/orders | مشتری | حساب فعال و پروفایل کامل برای ثبت | OFFLINE_DRAFT / OFFLINE_WRITE_QUEUE | جریان بدون پیوست پیاده شده | قرارداد ایزوله بررسی شد |
| `/app/history` | `/customer/history` | تاریخچه و وضعیت | /api/orders/mine | مشتری | مالک سفارش | OFFLINE_READ | جزئی | اندروید اجرا نشده |
| `/app/orders/[id]` | `/customer/orders/[id]` | جزئیات، طرفین، گفتگو، پیوست، فاکتور، پرداخت، تحویل، امتیاز، شکایت | /api/orders/{id}، /api/orders/{id}/chat، /invoice، /pay-from-wallet، /complete، /cancel، /review، /complaint، /api/vault/share | مشتری | طرف سفارش؛ محدودیت هر تغییر در سرور | OFFLINE_READ / OFFLINE_DRAFT / OFFLINE_WRITE_QUEUE / ONLINE_ONLY | جزئی | قرارداد منتخب روی میزبان؛ اندروید اجرا نشده |
| `/app/wallet` | `/customer/wallet` | موجودی و تراکنش، رسیدهای در انتظار | /api/wallet، /api/wallet/charges، /api/wallet/charges/{id} | مشتری | کیف پول خود | ONLINE_ONLY | جزئی | قرارداد منتخب روی میزبان؛ اندروید اجرا نشده |
| `/app/wallet/charge` | `/customer/wallet/charge` | کارت واریز و ارسال رسید | /api/deposit-cards، /api/wallet/charges | مشتری | کیف پول خود | ONLINE_ONLY | جزئی | اندروید اجرا نشده |
| `/app/vault` | `/customer/vault` | بانک مدارک، افزودن، ویرایش و اشتراک | /api/vault، /api/vault/file، /api/vault/{id}، /api/vault/share | مشتری | مالک مدرک و عضو سفارش | ONLINE_ONLY | جزئی | اندروید اجرا نشده |
| `/app/complaints` | `/customer/complaints` | پرونده و ثبت دفاعیه | /api/complaints، /api/complaints/{id}/defense | مشتری | طرف پرونده | ONLINE_ONLY | جزئی | اندروید اجرا نشده |
| `/support-center` | `/support-center` | درخواست پشتیبانی و گفتگو | /api/support/requests، /api/support/requests/{id}/messages | مشتری/اپراتور/مدیر مؤسسه | مالک درخواست | ONLINE_ONLY | جزئی | قرارداد منتخب روی میزبان؛ اندروید اجرا نشده |
| `/operator` | `/operator` | کارهای جدید، آنلاین بودن، پذیرش و آمار | /api/orders/available، /api/wallet، /api/users/me/online، /api/orders/{id}/accept، /api/users/me/stats | اپراتور/مدیر مؤسسه | حساب فعال | ONLINE_ONLY | جزئی | قرارداد منتخب روی میزبان؛ اندروید اجرا نشده |
| `/operator/jobs` | `/operator/jobs` | کار جاری/پایان‌یافته، چت، فاکتور، انصراف، تحویل | /api/orders/mine، /api/orders/{id}، /chat، /invoice، /withdraw، /deliver | اپراتور/مدیر مؤسسه | عامل سفارش | ONLINE_ONLY | جزئی | قرارداد منتخب روی میزبان؛ اندروید اجرا نشده |
| `/operator/wallet` | `/operator/wallet` | موجودی، شبا و تسویه | /api/wallet، /api/wallet/settlements، /api/users/me | اپراتور/مدیر مؤسسه | کیف پول مجاز | ONLINE_ONLY | جزئی | اندروید اجرا نشده |
| `/operator/complaints` | `/operator/complaints` | شکایت و دفاع | /api/complaints، /api/complaints/{id}/defense | اپراتور | طرف پرونده | ONLINE_ONLY | جزئی | اندروید اجرا نشده |
| `/institute` | `/institute` | داشبورد، کارهای مؤسسه و پذیرش | /api/users/team، /api/orders/institute، /api/orders/available، /api/users/me/online، /api/orders/{id}/accept | مدیر مؤسسه | مؤسسه جاری | ONLINE_ONLY | جزئی | اندروید اجرا نشده |
| `/institute/team` | `/institute/team` | فهرست اعضا، حضور، قرارداد، گزارش و دعوت | /api/users/institute/reports?range={id}، /api/users/institute/worklog، /api/users/team/{id}/contract، /api/users/team/{id}، /api/users/team/{id}/stats، /api/users/team/pending-invites، /api/users/team/invite، /api/users/team/pending-invites/{id}، /api/users/institute/attendance?date_from={id}&date_to={id}، /api/users/institute/attendance، /api/users/team | مدیر مؤسسه | مؤسسه جاری | ONLINE_ONLY | جزئی | اندروید اجرا نشده |
| `/institute/complaints` | `/institute/complaints` | شکایت و دفاع | /api/complaints، /api/complaints/{id}/defense | مدیر مؤسسه | مؤسسه مرتبط | ONLINE_ONLY | جزئی | اندروید اجرا نشده |
| `/admin` | `/office/admin` | آمار مدیریتی | /api/admin/dashboard | مالک/کارمند | dashboard | ONLINE_ONLY | جزئی | قرارداد منتخب روی میزبان؛ اندروید اجرا نشده |
| `/admin/announcements` | `/office/admin/announcements` | مدیریت اطلاعیه | /api/admin/announcements، /api/admin/announcements/{id}، /api/admin/announcements/{id} | مالک/کارمند | content | ONLINE_ONLY | جزئی | اندروید اجرا نشده |
| `/admin/arbitration` | `/office/admin/arbitration` | پرونده بازرسی، چت و رأی | /api/admin/arbitration، /api/admin/arbitration/{id}/decision، /api/admin/arbitration/{id}/review، /api/admin/arbitration/{id}/messages | مالک/کارمند | arbitration | ONLINE_ONLY | جزئی | اندروید اجرا نشده |
| `/admin/blog` | `/office/admin/blog` | وبلاگ، انتشار و حذف | /api/admin/blog، /api/admin/blog/categories، /api/admin/blog/{id}/publish، /api/admin/blog/{id} | مالک/کارمند | content | ONLINE_ONLY | جزئی | اندروید اجرا نشده |
| `/admin/blog/[id]` | `/office/admin/blog/[id]` | ویرایش مقاله | /api/admin/blog/{id}، /api/admin/blog/categories، /api/admin/blog/seo-analyze | مالک/کارمند | content | ONLINE_ONLY | جزئی | اندروید اجرا نشده |
| `/admin/blog/categories` | `/office/admin/blog/categories` | ساخت، تغییر دسته و ترتیب | /api/admin/blog/categories، /api/admin/blog/categories/{id}، /api/admin/blog/categories/reorder | مالک/کارمند | content | ONLINE_ONLY | جزئی | اندروید اجرا نشده |
| `/admin/blog/new` | `/office/admin/blog/new` | ثبت مقاله و بررسی سئو | /api/admin/blog، /api/admin/blog/categories، /api/admin/blog/seo-analyze | مالک/کارمند | content | ONLINE_ONLY | جزئی | اندروید اجرا نشده |
| `/admin/chats` | `/office/admin/chats` | گفتگو و فیلترهای مدیریتی | /api/admin/conversations، /api/admin/orders/{id}/chat، /api/admin/orders/{id}/chat | مالک/کارمند | chats | ONLINE_ONLY | جزئی | اندروید اجرا نشده |
| `/admin/deposit-cards` | `/office/admin/deposit-cards` | مدیریت کارت واریز | /api/deposit-cards/admin/all، /api/deposit-cards/admin، /api/deposit-cards/admin/{id}، /api/deposit-cards/admin/{id} | مالک/کارمند | deposit_cards | ONLINE_ONLY | جزئی | اندروید اجرا نشده |
| `/admin/institutes` | `/office/admin/institutes` | مدیریت و تأیید مؤسسه | /api/admin/institutes، /api/admin/institutes/{id}، /api/admin/institutes/{id}/status | مالک/کارمند | institutes | ONLINE_ONLY | جزئی | اندروید اجرا نشده |
| `/admin/orders` | `/office/admin/orders` | نمایش سفارش و گفتگو | /api/admin/orders، /api/admin/orders/{id}/chat، /api/admin/orders/{id}/chat | مالک/کارمند | orders | ONLINE_ONLY | جزئی | اندروید اجرا نشده |
| `/admin/payments` | `/office/admin/payments` | بررسی رسید، اصلاح و تسویه | /api/wallet/charges/pending، /api/wallet/settlements/pending، /api/wallet/settlements/{id}/review، /api/wallet/charges/{id}/review، /api/wallet/charges/{id}/amount | مالک/کارمند | finance | ONLINE_ONLY | جزئی | اندروید اجرا نشده |
| `/admin/rate-card` | `/office/admin/rate-card` | مدیریت نوع خدمت و نرخ | /api/services/admin/types، /api/services/admin/types/{id} | مالک/کارمند | services | ONLINE_ONLY | جزئی | اندروید اجرا نشده |
| `/admin/rate-card/[id]` | `/office/admin/rate-card/[id]` | ویرایش اقلام نرخ | /api/services/admin/types، /api/services/admin/items، /api/services/admin/items/{id} | مالک/کارمند | services | ONLINE_ONLY | جزئی | اندروید اجرا نشده |
| `/admin/settings` | `/office/admin/settings` | تنظیمات سایت، پیامک و کیف پول | /api/settings/all، /api/settings/sms/melipayamak/status، /api/settings، /api/settings/sms/melipayamak/credit، /api/settings/sms/melipayamak/numbers، /api/settings/sms/melipayamak/test | مالک/کارمند | settings | ONLINE_ONLY | جزئی | اندروید اجرا نشده |
| `/admin/staff` | `/office/admin/staff` | کارمند و مجوزها | /api/admin/staff، /api/admin/staff/{id}/permissions، /api/admin/staff/{id}، /api/admin/staff/{id}، /api/admin/staff/{id} | مالک/کارمند | staff | ONLINE_ONLY | جزئی | اندروید اجرا نشده |
| `/admin/users` | `/office/admin/users` | کاربران و فیلترها | /api/admin/users | مالک/کارمند | users | ONLINE_ONLY | جزئی | اندروید اجرا نشده |
| `/admin/users/[id]` | `/office/admin/users/[id]` | اطلاعات و مدارک کاربر | /api/admin/users/{id}، /api/admin/users/{id}، /api/admin/users/{id}/status، /api/admin/users/{id}/stats، /api/admin/users/{id}/documents | مالک/کارمند | users | ONLINE_ONLY | جزئی | اندروید اجرا نشده |
| `/admin/users/[id]/vault` | `/office/admin/users/[id]/vault` | بازرسی بانک مدارک | /api/admin/vault/{id} | مالک/کارمند | users | ONLINE_ONLY | جزئی | اندروید اجرا نشده |
| `/support` | `/office/support` | صف و گفتگو با کاربران | /api/support/requests، /api/support/requests/{id}/messages | مالک/کارمند | chats | ONLINE_ONLY | جزئی | قرارداد منتخب روی میزبان؛ اندروید اجرا نشده |
| `/support/complaints` | `/office/support/complaints` | فهرست پرونده‌های پشتیبانی | /api/support/complaints | مالک/کارمند | complaints | ONLINE_ONLY | جزئی | اندروید اجرا نشده |
| `/admin/landing` | — | ویرایش و انتشار لندینگ وب | PUT /api/admin/landing، POST /api/admin/landing/image | مالک | admin | — | خارج از محدودهٔ اپ | — |
| `/` | — | لندینگ Next.js | — | وب | — | — | خارج از محدوده | — |
| `/launch` | — | راه‌انداز PWA | — | وب | — | — | خارج از محدوده | — |
| `/setup` | — | نصب اولیه سرور | /api/setup/request-otp، /api/setup/complete | وب | — | — | خارج از محدوده | — |
| `/services/price` | — | ریدایرکت ۳۰۸ به خدمات | — | وب | — | — | خارج از محدوده | — |
| `/sitemap.xml` | — | نقشه سایت | — | وب | — | — | خارج از محدوده | — |
| `/robots.txt` | — | ربات‌ها | — | وب | — | — | خارج از محدوده | — |
| `/manifest.webmanifest` | — | مانیفست وب | — | وب | — | — | خارج از محدوده | — |

۵۵ فایل صفحه شامل ۵۱ مسیر کاربری و چهار صفحهٔ ویژهٔ وب است. ریدایرکت ۳۰۸ تعرفه، robots، sitemap و manifest در کنار صفحه‌ها ثبت شده‌اند. پوشش قابلیت‌های درون هر مسیر از جمله فرم‌ها، آپلود، مالی و داوری در پذیرش دستگاه باید جداگانه بررسی شود.
