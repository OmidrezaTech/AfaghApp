# ساخت Android در ویندوز

SDK 56، JDK 17، Node سازگار (ترجیحاً LTS)، Android SDK Platform 36، Platform-Tools و Build-Tools موردنیاز Gradle را آماده کنید. Android Studio یا SDK Manager می‌تواند اجزای SDK را فراهم کند. `JAVA_HOME` و `ANDROID_HOME` به همان نصب اشاره کنند. مستندات [Expo SDK](https://docs.expo.dev/versions/) و [ساخت محلی Expo](https://docs.expo.dev/guides/local-app-development/).

از مسیر `mobile` در ریشهٔ مخزن:

```powershell
npm.cmd ci
$env:EXPO_PUBLIC_APP_VARIANT='development'
$env:EXPO_PUBLIC_API_URL='http://10.0.2.2:8000'
npx.cmd expo prebuild --platform android --no-install --template expo-template-bare-minimum@56.0.38
npx.cmd expo run:android
```

برای USB بعد از تأیید دستگاه در `adb devices`، از `adb reverse tcp:8000 tcp:8000` و `http://127.0.0.1:8000` برای همان بک‌اند آزمایشی استفاده کنید. در Android emulator از `10.0.2.2` استفاده می‌شود. تنظیمات تست PostgreSQL و Redis ایزوله در `docker-compose.demo.yml` مخزن مستند شده‌اند. اگر دسترسی مستقیم به پورت بک‌اند نیاز شد، از همان محیط ایزوله یا پراکسی وبِ آزمایشی استفاده کنید.

### APK تست مستقل

```powershell
$env:EXPO_PUBLIC_APP_VARIANT='test'
$env:EXPO_PUBLIC_API_URL='http://10.0.2.2:8000'
npx.cmd expo prebuild --platform android --no-install --template expo-template-bare-minimum@56.0.38
Push-Location android
.\gradlew.bat :app:assembleRelease
Pop-Location
```

Gradle قالب محلی را با امضای تست می‌سازد. مسیر مورد انتظار پس از خروج موفق `mobile/android/app/build/outputs/apk/release/app-release.apk` است. این Variant بستهٔ جاوااسکریپت را در APK جاسازی می‌کند. برای Development Build می‌توان `:app:assembleDebug` را اجرا کرد و با `npm run start` به Metro متصل شد. اگر از Android تولیدشده جهت دیگری استفاده شده، آن را در یک checkout تازه یا پس از بررسی فایل‌های Native با Prebuild مناسب همان Variant بازتولید کنید.

در این میزبان Prebuild با همین قالب موفق شد. دو تلاش ساخت APK به‌دلیل پاسخ ۴۰۴ Google Maven برای Android Gradle Plugin 8.5.0 متوقف شدند. بارگیری فایل‌های رسمی Windows Platform-Tools و CLI هم پاسخ ۴۰۴ داد. ساخت و تست دستگاه به SDK و دسترسی به Google Maven نیاز دارد.

### محیط محلی این اجرا

در اجرای ادامه، ابزارها در فضای کاری محلی زیر `AfaghApp Mobile/.android-tools/sdk` نصب شدند. بسته‌های Android SDK، Build-Tools نسخه‌های ۳۵٫۰٫۰ و ۳۶٫۰٫۰، NDK و CMake با چک‌سام فهرست رسمی Android تطبیق داده شدند. برای قطع‌های TLS مخزن Google Maven، Maven Central و Gradle Plugin Portal از آینهٔ HTTPS و کش موقت loopback استفاده شد. فایل‌های محلی `maven-relay.init.gradle` و `sdk-alignment.init.gradle` مسیر مخازن و تراز NDK ‏27.1.12297006 و CMake ‏3.22.1 را تعیین کردند. برای سقف ۲۶۰ نویسهٔ Ninja، پوشهٔ ساخت با `subst` به مسیر کوتاه موقت نگاشت شد. این تنظیم‌ها در تنظیمات سراسری Gradle ذخیره نشدند.

افزونهٔ `plugins/with-sqlcipher-runtime.cjs` در زمان Prebuild وظیفه‌ای به Gradle می‌افزاید که `libcrypto.so` را از وابستگی OpenSSL مورد استفادهٔ Expo SQLite در بستهٔ اندروید قرار می‌دهد. افزونه و نسخهٔ وابستگی با ارتقای Expo SQLite باید هم‌زمان بررسی شوند.

برای ساخت محلی، درایو محیط ساخت و کش Gradle باید فضای کافی برای خروجی‌های CMake، Kotlin و DEX داشته باشد. تلاش روی درایو C به خطای کمبود فضا رسید. پوشهٔ اختصاصی `D:\AfaghAndroid` مسیر کوتاه و مجزا برای ادامهٔ همان ساخت است. [راهنمای ساخت Reanimated روی ویندوز](https://docs.swmansion.com/react-native-reanimated/docs/guides/building-on-windows/)

APK آزمایشی `AfaghApp Mobile/output/AfaghApp-test-arm64.apk` برای `arm64-v8a` و شناسهٔ `ir.afaghapp.android.test` ساخته شد. Gradle باندل Hermes را در بسته قرار داد و امضا با گواهی آزمایشی بررسی شد. در تست با گوشی، `EXPO_PUBLIC_API_URL=http://127.0.0.1:8000` به همراه `adb reverse tcp:8000 tcp:18000` برای نمونهٔ FastAPI ایزوله روی پورت ۱۸۰۰۰ استفاده می‌شود. نصب روی گوشی به شناسایی آن با وضعیت `device` در ADB نیاز دارد.

### AAB و انتشار

`eas.json` پروفایل مستقل `production` با خروجی App Bundle دارد. گزینهٔ محلی `:app:bundleRelease` پس از ساخت پیکربندی `production`، تنظیم origin HTTPS و امضای مجاز قابل استفاده است. شناسهٔ پیشنهادی `ir.afaghapp.android` پیش از انتشار باید با مالک پروژه و مارکت تثبیت شود. اطلاعات حساب مارکت، کلید امضا، متن حریم خصوصی و بررسی سیاست مالی پیش‌نیاز انتشارند.
