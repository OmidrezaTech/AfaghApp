# بازسازی رابط اندروید آفاق‌اپ

**محدودهٔ فعلی اپ اندروید** شامل ورود با شماره و کد تأیید، سپس پیشخوان حساب فعال است. صفحات عمومی سایت از مسیرهای اندروید حذف شده‌اند. کاتالوگ انتخاب خدمت در فرم درخواست داخل پنل باقی است. وبلاگ و اطلاعیهٔ مدیریتی همچنان تابع نقش پنل هستند. خروج از حساب، توکن را از SecureStore پاک می‌کند و مسیرهای محافظت‌شدهٔ پنل از تاریخچه خارج می‌شوند. جهت راست‌به‌چپ پیش از شروع React Native در اندروید فعال می‌شود و در پوسته‌های ورود و پنل نیز روی چیدمان اعمال می‌شود. [مسیرهای محافظت‌شدهٔ Expo Router](https://docs.expo.dev/router/advanced/protected/)

TypeScript، ESLint و ۲۶ آزمون موبایل موفق شدند. آزمون مسیریاب، بازگشت پیوند قدیمی صفحهٔ عمومی به ورود، پیشخوان نشست فعال و پاک شدن مسیرهای پنل پس از خروج را تأیید کرد. APK آزمایشی `AfaghApp-panel-rtl-arm64.apk` با مبدأ `https://afaghapp.ir` ساخته و روی Android 12 نصب شد. هش بستهٔ نصب‌شده با خروجی برابر بود و React Native اجرا شد. مشاهدهٔ چیدمان روی گوشی به‌دلیل قفل بودن صفحه انجام نشد.

در اصلاح تراز، عنوان و برچسب فارسی در لبهٔ آغاز پاراگراف راست‌به‌چپ قرار می‌گیرند. React Native اندروید ۰٫۸۵ تراز `Text` را نسبت به جهت پاراگراف تفسیر می‌کند. فیلد جست‌وجو و کادر پیام با تراز فیزیکی راستِ `TextInput` تنظیم شده‌اند. شماره و کد تأیید جهت عددی چپ‌به‌راست و چینش وسط خود را دارند. جای لوگوی ورود و عنوان پنل مطابق تصویر مرجع در سمت راست است. [راهنمای محلی‌سازی Expo](https://docs.expo.dev/guides/localization/#right-to-left-support)

برای این اصلاح، TypeScript، ESLint و ۲۷ آزمون موبایل موفق شدند. APK مستقل آزمایشی `AfaghApp-rtl-corrected-arm64.apk` با SHA-256 برابر `2B9BD6F05DA74936BCE1A69F2E2C84D2A812D6A4F989A548CCFC2D75DFE7A384` روی گوشی ARM64 با Android 12 نصب شد. هش بستهٔ نصب‌شده با خروجی برابر بود و اجرای React Native در لاگ دستگاه ثبت شد. قفل گوشی مانع ثبت تصویر و مقایسهٔ تراز در نسخهٔ نصب‌شده شد.

## سابقهٔ بازسازی رابط

مرجع این تغییر [فهرست تصاویر وب‌اپ](../../tmp/afaghapp-web-design-reference/INDEX.md) و استایل‌های `frontend/src/app/dock.css` و `frontend/src/app/workspace.css` است. رابط بومی مستقیماً از داده‌های API و وضعیت حساب استفاده می‌کند. مبدأ نسخهٔ متصل به سایت `https://afaghapp.ir` است.

| مسیر اندروید | مرجع وب‌اپ | تغییر رابط |
| --- | --- | --- |
| `/login` | [شمارهٔ همراه](../../tmp/afaghapp-web-design-reference/screenshots/public-10-login.png)، [کد تأیید](../../tmp/afaghapp-web-design-reference/screenshots/auth-01-otp.png)، [تکمیل نام](../../tmp/afaghapp-web-design-reference/screenshots/auth-03-profile-setup.png) | سربرگ، پنل ورود، نشان مرحله، ورودی متمرکز، خطای کد و زمان ارسال مجدد. حسابی که در پاسخ OTP تازه ساخته شده ابتدا نام را ثبت می‌کند. |
| `/customer` و `/customer/history` | [پیشخوان مشتری](../../tmp/afaghapp-web-design-reference/screenshots/customer-01-dashboard.png) | فهرست مجازی‌شده، تب‌های در جریان و آرشیو، جستجوی خدمت یا شماره و نشان وضعیت. |
| `/customer/new` | [درخواست جدید](../../tmp/afaghapp-web-design-reference/screenshots/customer-02-new-order.png) | جستجو و کارت‌های عمودی انتخاب دسته. حفظ دسته و ریزخدمت در عبور از ورود و ثبت با صف موجود. |
| `/customer/orders/[id]` و جزئیات سفارش نقش‌های دیگر | [گفتگو](../../tmp/afaghapp-web-design-reference/screenshots/customer-04-order-detail.png)، [فاکتور و پرداخت](../../tmp/afaghapp-web-design-reference/screenshots/customer-05-conversation.png) | سربرگ طرف گفتگو، خلاصهٔ سفارش، حباب‌ها، تاریخ و زمان، کادر پیام ثابت و کارت پرداخت جداگانه. |
| `/profile`، `/customer/wallet` و `/customer/vault` | [پروفایل](../../tmp/afaghapp-web-design-reference/screenshots/customer-10-profile.png)، [کیف پول](../../tmp/afaghapp-web-design-reference/screenshots/customer-06-wallet.png)، [بانک مدارک](../../tmp/afaghapp-web-design-reference/screenshots/customer-08-vault.png) | کارت هویت و پیوندهای نقش، کارت موجودی و گردش، تب‌های متن و فایل، گروه‌بندی و جستجوی مدارک. |
| `/operator`، `/institute` و `/institute/team` | [اپراتور](../../tmp/afaghapp-web-design-reference/screenshots/operator-01-dashboard.png)، [مؤسسه](../../tmp/afaghapp-web-design-reference/screenshots/institute-01-dashboard.png)، [اعضا و تیم](../../tmp/afaghapp-web-design-reference/screenshots/institute-02-team.png) | نوار نقش، کارت‌های آماری، وضعیت دریافت کار، گزارش دوره‌ای و تب‌های تیم. رقم‌های گزارش از قراردادهای فعلی سرور می‌آیند. |
| `/office/admin` و `/office/support` | [منوی مدیریت](../../tmp/afaghapp-web-design-reference/screenshots/admin-02-menu.png)، [صندوق پشتیبانی](../../tmp/afaghapp-web-design-reference/screenshots/support-01-inbox.png) | منوی راست با گروه‌بندی، جستجو و کنترل مجوز، کارت‌های پیشخوان و صندوق پشتیبانی گروه‌بندی‌شده بر اساس کاربر. |
| `/services` و `/services/[slug]` | [کاتالوگ](../../tmp/afaghapp-web-design-reference/screenshots/public-06-services.png)، [جزئیات ریزخدمت](../../tmp/afaghapp-web-design-reference/screenshots/public-09-service-detail.png) | سربرگ عمومی، شبکهٔ کاتالوگ، فیلتر دسته، تصویر و تعرفه در کارت ثبت درخواست. |

نقطهٔ ورود به اپ برای مهمان `/login` است. حساب فعال به پیشخوان نقش یا اولین مقصد مجاز کارکنان می‌رود. جزئیات خدمت، مسیر ثبت، پیگیری سفارش و کاتالوگ عمومی در ناوبری در دسترس‌اند. فهرست منوی دفتر بر مبنای همان مجوزهایی ساخته می‌شود که در مسیر و API اعمال می‌شوند.

این جدول تغییرات کد را ثبت می‌کند. تطبیق تصویری، آزمون صفحه‌کلید و پیمایش روی گوشی، و برابری صفحه‌به‌صفحهٔ تمام فرم‌های دفتر و مسیرهای فرعی معیارهای آزمون مستقل دارند. آپلود خصوصی همچنان به قرارداد مجاز سرور نیاز دارد.

## نتیجهٔ ساخت و آزمون

- TypeScript، ESLint و ۲۲ آزمون Jest/RNTL در `mobile/` موفق شدند. سناریوی مشتری، ادامهٔ انتخاب خدمت پس از OTP، کنترل ارسال دوباره و مشاهدهٔ چت و فاکتور را پوشش داد. آزمون دسترسی مقصدهای منوی دفتر هم اجرا شد.
- قرارداد FastAPI و سناریوی HTTP محلی با SQLite موقت موفق شدند. کد نادرست و درست، حساب جدید و ذخیرهٔ نام، سفارش و پیام با کنترل تکرار، رویداد Socket.IO و فاکتور بررسی شدند.
- Gradle، APK مستقل آزمایشی `ir.afaghapp.android.test` را برای `arm64-v8a` ساخت. امضای v2، هم‌ترازی ۱۶ کیلوبایتی، باندل Hermes و وابستگی‌های بومی بررسی شدند. اندازهٔ APK ‏۵۵٬۶۲۲٬۷۰۷ بایت و SHA-256 آن `65E9322A81C158BD445F7F3162B990625BA91506AA9F2E2B5A998EAE3D246620` است.
- نصب روی Android 12 موفق شد. هش بستهٔ نصب‌شده با خروجی برابر بود و اجرای React Native در لاگ دستگاه ثبت شد. گوشی در صفحهٔ قفل ماند و مقایسهٔ تصویری نسخهٔ اجراشده و آزمون لمس و صفحه‌کلید روی همان دستگاه انجام نشد.
