# قراردادهای API موبایل

| جریان | قرارداد فعلی |
| --- | --- |
| ورود | POST /api/auth/request-otp {phone} → resendAfter، POST /api/auth/verify-otp {phone,code,full_name} → token، GET /api/auth/me |
| عمومی | GET /api/content/services، GET /api/content/services/{slug}، GET /api/content/site، GET /api/content/announcements، GET /api/blog و /api/blog/categories |
| درخواست | GET /api/orders/service-catalog، GET /api/orders/mine و /api/orders/{id}. فرم موبایل بدنهٔ مشترک `serviceTypeId` و `description` را از طریق `POST /api/mobile/outbox/orders` می‌فرستد. `POST /api/orders` مسیر عادی سازگار وب است |
| عملیات اپراتور | GET /api/orders/available، POST /api/users/me/online، POST /api/orders/{id}/accept با accept، POST /withdraw و /deliver |
| چت | GET و POST /api/orders/{id}/chat، بدنهٔ multipart با body، بازیابی REST پس از Socket.IO |
| فاکتور و پرداخت | GET، POST و PUT /api/orders/{id}/invoice، POST /invoice/cancel و /pay-from-wallet؛ تعداد و شناسهٔ تعرفه بر اساس قرارداد سرور |
| پروفایل و مؤسسه | GET و PATCH /api/users/me، GET /api/orders/institute، GET /api/users/team |
| کیف پول و یادداشت | GET /api/wallet و /charges، DELETE /charges/{id}، POST /settlements، GET /api/deposit-cards، GET/POST /api/vault و PATCH/DELETE /api/vault/{id} |
| دفتر و پشتیبانی | GET /api/admin/dashboard، GET و POST /api/support/requests، GET و POST /api/support/requests/{id}/messages، GET /api/complaints و POST /api/complaints/{id}/defense |

پروفایل `production` شامل `EXPO_PUBLIC_APP_VARIANT=production` و `EXPO_PUBLIC_API_URL=https://afaghapp.ir` است. در `test` می‌توان مبدأ ایزوله یا نشانی HTTPS را هنگام ساخت تعیین کرد. درخواست‌ها، زمان انتظار و پردازش خطا از `src/api/client.ts` عبور می‌کنند. اپ از مسیرهای عملیاتی `/api/...` استفاده می‌کند. مسیرها و قابلیت‌های وب در [ماتریس انتقال](FEATURE_PARITY_MATRIX.md) آمده‌اند.

شناسهٔ دسته و ریزخدمت در عبور از OTP حفظ می‌شوند و فرم آن‌ها را با `service-catalog` تطبیق می‌دهد. قرارداد سفارش شناسهٔ ریزخدمت را دریافت نمی‌کند. نام ریزخدمت انتخابی در `description` ثبت می‌شود و شناسهٔ دسته در `serviceTypeId` می‌آید. برای مشتری جدید، اطلاعات لازم با `PATCH /api/users/me` در همان فرم تکمیل می‌شود.

نسخهٔ پروتکل صف از `GET /api/mobile/outbox` خوانده می‌شود. ثبت سفارش بدون فایل و پیام متنی با UUID ثابت در هدر `Idempotency-Key` انجام می‌شوند. نسخهٔ آنلاین بعد از دریافت `entityId` همان عملیات، جزئیات سفارش را باز می‌کند. عملیات مالی و فایل در این صف قرار نمی‌گیرند.

پیش‌نمایش و ذخیرهٔ اختیاری تصاویر با Bearer حساب جاری از `/api/mobile/files` انجام می‌شود. Android از کاربر مقصد ذخیره را می‌پرسد. پاسخ فعلی سرور برای PDF و سایر قالب‌های غیرتصویری پیش‌نمایش نمی‌دهد و مسیر بارگذاری خصوصی در همین مجموعه وجود ندارد. این تغییر موبایل به تغییر API زنده نیاز ندارد.
