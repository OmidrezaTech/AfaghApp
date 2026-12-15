# قراردادهای API موبایل

| جریان | قرارداد فعلی |
| --- | --- |
| ورود | POST /api/auth/request-otp {phone} → resendAfter، POST /api/auth/verify-otp {phone,code,full_name} → token، GET /api/auth/me |
| عمومی | GET /api/content/services، GET /api/content/services/{slug}، GET /api/content/site، GET /api/content/announcements، GET /api/blog و /api/blog/categories |
| درخواست | GET /api/orders/service-catalog، POST /api/orders با serviceTypeId و description، GET /api/orders/mine و /api/orders/{id} |
| عملیات اپراتور | GET /api/orders/available، POST /api/users/me/online، POST /api/orders/{id}/accept با accept، POST /withdraw و /deliver |
| چت | GET و POST /api/orders/{id}/chat، بدنهٔ multipart با body، بازیابی REST پس از Socket.IO |
| فاکتور و پرداخت | GET، POST و PUT /api/orders/{id}/invoice، POST /invoice/cancel و /pay-from-wallet؛ تعداد و شناسهٔ تعرفه بر اساس قرارداد سرور |
| پروفایل و مؤسسه | GET و PATCH /api/users/me، GET /api/orders/institute، GET /api/users/team |
| کیف پول و یادداشت | GET /api/wallet و /charges، DELETE /charges/{id}، POST /settlements، GET /api/deposit-cards، GET/POST /api/vault و PATCH/DELETE /api/vault/{id} |
| دفتر و پشتیبانی | GET /api/admin/dashboard، GET و POST /api/support/requests، GET و POST /api/support/requests/{id}/messages، GET /api/complaints و POST /api/complaints/{id}/defense |

موبایل در مبدأ اختصاصی `EXPO_PUBLIC_API_URL` درخواست می‌فرستد. مقدار می‌تواند URL پایه باشد و پسوند `/api` خودکار کنار گذاشته می‌شود. درخواست‌ها محدودیت زمانی دارند. هیچ اعتبار یا URL عملیاتی در پروژه تعبیه نشده است. مسیرها و قابلیت‌های کامل وب در [ماتریس انتقال](FEATURE_PARITY_MATRIX.md) آمده‌اند.

نسخهٔ پروتکل صف از `GET /api/mobile/outbox` خوانده می‌شود. ثبت سفارش بدون فایل و ارسال پیام متنی از مسیرهای اختصاصی Outbox و UUID ثابت انجام می‌شوند. پیش‌نمایش تصویر فقط از API مجوزدار `/api/mobile/files` خوانده می‌شود. این مسیرها نیازمند افزودن کد بک‌اند همین مرحله به محیط آزمایشی‌اند.
