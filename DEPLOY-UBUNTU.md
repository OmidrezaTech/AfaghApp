# استقرار آفاق‌اپ روی سرور با SSL

اسکریپت `deploy-server.sh` برای سرور Ubuntu آماده است. دامنهٔ پیش‌فرض `afaghapp.ir` و ایمیل حساب صدور گواهی `OmidrezaTech@gmail.com` است. تا زمانی که سرور و DNS آماده نباشند، گواهی عمومی صادر نمی‌شود. این ایمیل برای SSL است و سرویس میزبانی ایمیل نصب نمی‌شود.

## ۱. بعد از خرید سرور

Ubuntu 24.04 یا 26.04 LTS انتخاب مناسبی برای این مسیر است. دسترسی SSH و کاربر دارای `sudo` لازم است. فضای کافی برای imageها، دیتابیس، آپلود و اولین build در نظر بگیرید.

در پنل DNS دامنه، `YOUR_SERVER_IPV4` را با IP عمومی سرور جدید جایگزین کنید؛ هیچ IP قدیمی در تنظیمات پروژه لازم نیست:

| نوع | نام | مقدار |
|---|---|---|
| A | `@` | `YOUR_SERVER_IPV4` |
| A | `www` | `YOUR_SERVER_IPV4` |

رکورد `AAAA` فقط وقتی بماند که IPv6 آن واقعاً به همین سرور می‌رسد. برای اولین صدور SSL، اگر CDN دارید موقتاً حالت DNS-only را فعال کنید تا هر دو نام مستقیماً به مبدأ برسند. اگر رکورد CAA تعریف کرده‌اید، اجازهٔ صدور برای مرجع صدور مورد استفادهٔ Caddy را بررسی کنید.

در فایروال پنل میزبان و فایروال سرور، `80/tcp` و `443/tcp` را باز کنید؛ دسترسی SSH خود را حفظ کنید. `443/udp` برای HTTP/3 اختیاری است. سرویس دیگری نباید این پورت‌ها را اشغال کرده باشد. اسکریپت وب‌سرور قبلی را خودکار متوقف نمی‌کند و تنظیمات فایروال را تغییر نمی‌دهد.

## ۲. دریافت پروژه و اجرا

### انتقال دستی بستهٔ سرور

اگر بستهٔ `AfaghApp-server.tar.gz` را دارید، آن را به پوشهٔ خانگی کاربر SSH روی سرور کپی کنید. بسته شامل اسکریپت، Compose، Caddy و فایل‌های وب و بک‌اند است. روی Ubuntu، Docker Engine و افزونهٔ Compose را طبق راهنمای رسمی نصب و فعال کنید. [نصب Docker Engine و Compose روی Ubuntu](https://docs.docker.com/engine/install/ubuntu/)

در سرور با همان کاربر SSH این فرمان‌ها را اجرا کنید. مقدار `YOUR_SERVER_IPV4` را با IPv4 عمومی سرور جایگزین کنید. اگر دامنه یا ایمیل SSL متفاوت است، گزینه‌های `--domain` و `--email` را هم اضافه کنید.

```bash
mkdir -p ~/apps/AfaghApp
tar -xzf ~/AfaghApp-server.tar.gz -C ~/apps/AfaghApp
cd ~/apps/AfaghApp
sudo apt-get update
sudo apt-get install -y ca-certificates curl openssl libc-bin iproute2
bash deploy-server.sh --check --server-ip YOUR_SERVER_IPV4
bash deploy-server.sh --manual --server-ip YOUR_SERVER_IPV4
```

`--manual` از Docker نصب‌شده برای ساخت و اجرای سرویس‌های آفاق‌اپ استفاده می‌کند. دستورها را در حساب کاربری یکسان اجرا کنید تا مسیر کلیدهای اجرا یکسان بماند. برای به‌روزرسانی با بستهٔ بعدی، آن را در پوشهٔ تازه باز کنید و اسکریپت را با همان کاربر اجرا کنید تا نصب از همان volumeها و کلیدها استفاده کند.

### دریافت از Git و نصب خودکار

مخزن اصلی `OmidrezaTech/AfaghApp` است. اگر دسترسی Git نیاز به احراز هویت داشت، ورود را روی خود سرور انجام دهید و توکن را در فایل پروژه یا فرمان ذخیره نکنید.

```bash
sudo apt-get update
sudo apt-get install -y git ca-certificates
mkdir -p ~/apps
cd ~/apps
git clone https://github.com/OmidrezaTech/AfaghApp.git
cd AfaghApp

# به جای YOUR_SERVER_IPV4، IP عمومی سرور خود را بنویسید
bash deploy-server.sh --server-ip YOUR_SERVER_IPV4
```

روی سرور تازه، اسکریپت Docker Engine و افزونهٔ Compose را از مخزن رسمی Docker نصب می‌کند. اگر Docker آماده باشد از همان استفاده می‌کند؛ بسته‌های متداخل موجود را حذف نمی‌کند. در صورت نیاز فرمان‌های مدیریتی را با `sudo` اجرا می‌کند و عضویت گروه‌های کاربر را تغییر نمی‌دهد. اگر دانلود از مخزن Docker با محدودیت شبکه مواجه شد، مطابق راهنمای رسمی Docker یا بسته‌های سازگار Ubuntu آن را نصب کنید و سپس اسکریپت را دوباره اجرا کنید؛ بسته‌های Docker CE و Ubuntu را با هم مخلوط نکنید.

پس از نصب Docker، بررسی بدون اجرای سرویس و بدون ساخت کلید هم در دسترس است:

```bash
bash deploy-server.sh --check --server-ip YOUR_SERVER_IPV4
```

این بررسی DNS، تطبیق IPv4 داده‌شده، پورت‌های محلی و ساختار Compose را کنترل می‌کند؛ باز بودن پورت از اینترنت را تضمین نمی‌کند. گزینهٔ `--server-ip` اختیاری است، اما استفاده از آن در اولین اجرا کمک می‌کند DNS قدیمی یا CDN اشتباه پیش از build شناسایی شود.

اجرای عادی:

- کلیدهای تصادفی دیتابیس و JWT را بیرون از مخزن در `~/.local/state/afaghapp/runtime.conf` با دسترسی `600` می‌سازد؛ در اجراهای بعدی همان کلیدها حفظ می‌شوند.
- نسخهٔ production را با فایل مستقل `docker-compose.production.yml` می‌سازد؛ این فایل با Compose توسعه ترکیب نمی‌شود.
- PostgreSQL، Redis، بک‌اند، فرانت‌اند و Caddy را با بررسی سلامت سرویس‌ها بالا می‌آورد.
- SSL دامنه و `www`، انتقال HTTP به HTTPS و هدایت `www` به نشانی اصلی را تنظیم می‌کند. Caddy گواهی‌ها را در volume ماندگار نگه می‌دارد و تمدید می‌کند.
- پیش از اعلام موفقیت، گواهی معتبر هر دو نام و پاسخ سلامت برنامه را از مبدأ بررسی می‌کند؛ اگر صدور هنوز انجام نشده باشد، خطا و مسیر لاگ می‌دهد.

فقط Caddy پورت عمومی دارد. دیتابیس، Redis، فرانت و بک‌اند داخل شبکهٔ Docker هستند. حساب‌ها و داده‌های آزمایشی محلی به سرور منتقل یا خودکار ساخته نمی‌شوند. imageهای زیرساخت و پایهٔ build از نسخه‌های رسمی Docker در ECR Public دریافت می‌شوند؛ سرور همچنان برای دانلود وابستگی‌های npm و Python به اینترنت نیاز دارد.

## ۳. ورود اولیه و SSL

پس از پیام موفقیت، این نشانی را باز کنید و مالک اولیه را با شمارهٔ همراه خود ثبت کنید:

```text
https://afaghapp.ir/setup
```

در فرم Setup، گزینه «اتصال به ملی‌پیامک» را انتخاب کنید. نوع اتصال باید با منشأ کلید مطابقت داشته باشد:

| نوع اتصال | اطلاعات لازم |
|---|---|
| کنسول ملی‌پیامک | API Key از console.melipayamak.com و شناسه الگوی OTP تأییدشده؛ نام کاربری لازم نیست |
| وب‌سرویس قدیمی | نام کاربری و API Key وب‌سرویس (نه رمز ورود پنل و نه کلید کنسول)، شناسه الگوی OTP تأییدشده |

- فقط خود کلید را در فیلد وارد کنید، نه آدرس کامل API. فاصله ابتدا و انتها حذف می‌شود.
- سرشماره برای ارسال الگوی OTP لازم نیست؛ برای پیامک متن آزاد شماره مجاز خود را ثبت کنید.
- شناسه پیش‌فرض 378438 صرفاً مقدار پیش‌فرض پروژه است؛ از معتبر و تأییدشده بودن آن برای حساب خود مطمئن شوید. الگو باید یک متغیر کد داشته باشد.
- شماره مالک و رمز عبور اضطراری پنل را وارد کنید، ارسال OTP را بزنید و کد واقعی دریافت‌شده را ثبت کنید. تنظیمات پیامک پس از تأیید OTP ذخیره می‌شوند.
- اگر Setup قبلاً تکمیل شده، از /login با رمز مدیر وارد شوید و در تنظیمات کلان سیستم نوع اتصال و کلید صحیح را ذخیره و تست کنید. Setup را با پاک کردن دیتابیس باز نکنید.
- حالت تست کد ثابت را در سرور عمومی فعال نکنید. Origin یک کنترل مرورگر است، نه احراز هویت مالک. راه‌اندازی اولیه را فقط با دسترسی محدود (مثلاً IP مالک در فایروال یا پراکسی) انجام دهید و پس از تکمیل Setup دسترسی عمومی را باز کنید.
- رد کلید توسط سرویس خارجی، IP غیرمجاز، شارژ ناکافی یا عدم تأیید الگو به تنظیمات حساب ملی‌پیامک هم وابسته است. کلید را برای پشتیبانی ارسال نکنید؛ فقط متن خطا را بفرستید.

کلید رمزگذاری تنظیمات SMS اکنون در volume ماندگار `afaghapp_backend_secrets` قرار می‌گیرد. در اولین ارتقا، `deploy-server.sh` قبل از بازسازی کانتینر، کلید نسخه قدیمی موجود را به volume منتقل می‌کند. اگر کانتینر قبلی قبلاً حذف شده و کلید آن قابل بازیابی نیست، کلید API را دوباره در Setup یا پنل مدیریت وارد کنید. هیچ نیازی به حذف دیتابیس نیست.

ایمیل SSL از قبل تنظیم است. برای دامنه یا ایمیل متفاوت:

```bash
bash deploy-server.sh --domain afaghapp.ir --email OmidrezaTech@gmail.com
```

تنظیمات در `runtime.conf` ذخیره می‌شوند. اجرا و فرمان‌های نگه‌داری را همیشه با همان کاربر سرور انجام دهید؛ اجرای یک بار با `sudo bash` و بار دیگر بدون آن می‌تواند مسیر کلیدها را عوض کند. `start.sh` هم به همین اسکریپت هدایت می‌شود.

## ۴. وضعیت، لاگ و به‌روزرسانی

```bash
cd ~/apps/AfaghApp
bash deploy-server.sh -- ps
bash deploy-server.sh -- logs --tail=100 caddy
bash deploy-server.sh -- logs --tail=100 backend frontend

# به‌روزرسانی؛ ابتدا از داده‌ها پشتیبان بگیرید
git status --short
git pull --ff-only origin main
bash deploy-server.sh --manual

# توقف و اجرای مجدد؛ داده‌ها باقی می‌مانند
bash deploy-server.sh -- stop
bash deploy-server.sh
```

فرمان‌های بعد از `--` به Compose با تنظیمات و کلیدهای همان نصب داده می‌شوند. `runtime.conf` را حذف یا رمزها را دستی عوض نکنید؛ تغییر مقدار در فایل، رمز دیتابیس موجود را تغییر نمی‌دهد. اگر volume دیتابیس موجود باشد و فایل کلیدها پیدا نشود، اسکریپت از تولید کلیدهای تازه و اجرای اشتباه جلوگیری می‌کند.

### Swagger و اتصال اپ موبایل

- [Swagger UI](https://afaghapp.ir/docs) و [OpenAPI JSON](https://afaghapp.ir/openapi.json) با نام کاربری `afagh-docs` و رمز اختصاصی نصب باز می‌شوند. هر دو مسیر خارج از نقشهٔ سایت‌اند و هدر `noindex` دارند.
- اسکریپت در اولین نصب یا به‌روزرسانی رمز Swagger را تولید و در فایل خصوصی `~/.local/state/afaghapp/runtime.conf` ذخیره می‌کند. با همان کاربر سرور برای خواندن رمز، `sed -n 's/^DOCS_PASSWORD=//p' ~/.local/state/afaghapp/runtime.conf` را اجرا کنید. در اجرای محلی، برای فعال کردن مستندات `DOCS_PASSWORD` را با دست‌کم ۳۲ کاراکتر تنظیم کنید.
- در فایل محیط Expo مقدار `EXPO_PUBLIC_API_URL=https://afaghapp.ir` را بگذارید. مسیر درخواست‌ها در کلاینت با `/api/` شروع می‌شود.
- در Swagger ابتدا `POST /api/auth/request-otp` و سپس `POST /api/auth/verify-otp` را با شماره و کد دریافتی اجرا کنید. مقدار `token` را در **Authorize** وارد کنید و `GET /api/auth/me` را امتحان کنید. در React Native برای درخواست‌های محافظت‌شده هدر `Authorization: Bearer <token>` را بفرستید.
- برای ارسال سفارش و پیام آفلاین، در هر عملیات یک UUID در هدر `Idempotency-Key` بفرستید و همان UUID را در تلاش مجدد همان عملیات تکرار کنید.

## ۵. پشتیبان‌گیری

برای یک پشتیبان هماهنگ، ابتدا ورود دادهٔ جدید را با توقف فرانت، Caddy و بک‌اند متوقف کنید و پس از پایان حتماً برنامه را دوباره اجرا کنید:

```bash
cd ~/apps/AfaghApp
umask 077
backup_dir="$HOME/afaghapp-backup-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$backup_dir"
bash deploy-server.sh -- stop caddy frontend backend
bash deploy-server.sh -- exec -T postgres pg_dump -U afaq -d afaq_db -Fc > "$backup_dir/database.dump"
bash deploy-server.sh -- run --rm --no-deps -T backend \
  python -c 'import tarfile,sys; t=tarfile.open(fileobj=sys.stdout.buffer,mode="w|gz"); t.add("/app/uploads",arcname="uploads"); t.close()' > "$backup_dir/uploads.tar.gz"
# کلید رمزگذاری پیامک: روی نسخه جدید volume ماندگار دارد.
bash deploy-server.sh -- run --rm --no-deps -T backend \
  python -c 'import tarfile,sys; t=tarfile.open(fileobj=sys.stdout.buffer,mode="w|gz"); t.add("/app/secrets",arcname="secrets"); t.close()' > "$backup_dir/backend-secrets.tar.gz"
cp "$HOME/.local/state/afaghapp/runtime.conf" "$backup_dir/runtime.conf"
bash deploy-server.sh
```

در نسخه‌های قبل از این اصلاح، کلید SMS در لایه کانتینر backend بود، نه volume. پیش از اولین ارتقا و در صورت وجود آن، با شناسه کانتینر آن را جداگانه در فضای خصوصی پشتیبان بگیرید:

```bash
# این دستور از کانتینر قدیمی موجود می‌خواند؛ بدون نمایش کلید
backend_id=$(bash deploy-server.sh -- ps -a -q backend)
# اگر فایل وجود دارد:
sudo docker cp "$backend_id:/app/secrets/sms-settings.key" - | tar -xO > "$backup_dir/sms-settings.key"
chmod 600 "$backup_dir/sms-settings.key"
```

پشتیبان دیتابیس، آپلود و فایل کلیدها را در فضای امن خارج از VPS هم نگه دارید. برای انتقال کامل سرور، volumeهای Caddy را هم حفظ کنید؛ حذف آن‌ها می‌تواند باعث صدور مجدد گواهی شود. در صورت استفاده از `AFAGH_STATE_DIR`، فایل کلیدها را از همان مسیر بردارید. بازیابی دیتابیس روی دادهٔ موجود باید با برنامهٔ مشخص و پس از بررسی پشتیبان انجام شود.

از `down -v` یا حذف volumeهای `afaghapp_*` استفاده نکنید؛ دیتابیس، فایل‌ها و گواهی‌ها در آن‌ها قرار دارند. اسکریپت در اجرای عادی volumeها را حذف نمی‌کند.

## ۶. عیب‌یابی

| وضعیت | اقدام |
|---|---|
| DNS پیدا نشد یا IP فرق دارد | رکوردهای `@` و `www`، پایان انتشار DNS و حالت CDN را بررسی کنید. |
| پورت اشغال است | با `sudo ss -ltnup` و `sudo docker ps` سرویس موجود را پیدا کنید؛ اسکریپت آن را متوقف نمی‌کند. |
| گواهی HTTPS تأیید نشد | لاگ Caddy، DNS هر دو نام، AAAA، CAA و دسترسی بیرونی به پورت‌های ۸۰ و ۴۴۳ را بررسی کنید. |
| build شکست خورد | دسترسی به ECR Public، رجیستری npm و PyPI، resolver و فضای دیسک سرور را بررسی و دوباره اجرا کنید. |
| سرویس unhealthy است | `bash deploy-server.sh -- ps` و لاگ همان سرویس را بخوانید. |
| API Key رد می‌شود | نوع اتصال (کنسول یا قدیمی)، کلید و Body ID همان حساب، مجوز IP سرور و اعتبار پنل را بررسی کنید؛ متن خطا را بدون کلید ارسال کنید. |
| فایل کلیدها گم شده | `runtime.conf` همان نصب را از پشتیبان بازیابی کنید؛ کلیدهای جدید نسازید. |

آزمون‌های اسکریپت بدون نصب Docker یا تغییر داده‌های واقعی با `python3 scripts/test-deploy-server.py` اجرا می‌شوند. برای آزمون رگرسیون Setup و قرارداد پیامک (بدون ارسال واقعی) پس از نصب وابستگی‌های backend، `cd backend && python -m unittest discover -s tests -v` را اجرا کنید.

روی دستگاه توسعه، `start-demo.sh` همچنان محیط محلی مستقل روی پورت ۳۰۰۱ را اجرا می‌کند؛ اسکریپت سرور را روی دستگاه توسعه برای اجرای عادی به کار نبرید.

## منابع رسمی

- [نصب Docker Engine روی Ubuntu](https://docs.docker.com/engine/install/ubuntu/)
- [HTTPS خودکار Caddy و پیش‌نیازهای DNS و شبکه](https://caddyserver.com/docs/automatic-https)
- [گزینهٔ email برای حساب صدور گواهی](https://caddyserver.com/docs/caddyfile/options#email)

## گیت پذیرش نسخه پیش از Commit / استقرار

در محیط توسعه که Docker daemon، Docker Compose، Node.js، Google Chrome و Playwright در دسترس هستند، از ریشه پروژه اجرا کنید:

```bash
bash scripts/run-release-qa.sh --live
```

اگر Playwright در مسیر دیگری نصب شده است، مقدار `PLAYWRIGHT_PATH` را مسیر پوشه پکیج Playwright بگذارید. پورت پیش‌فرض محلی QA برابر 3101 است (قابل تغییر با `QA_PORT`).

این فرمان پروژه Docker تصادفی و جدا از Production و Demo می‌سازد؛ از دیتابیس واقعی یا `runtime.conf` استفاده نمی‌کند. Build دقیق backend/frontend، آزمون‌های backend با PostgreSQL و Redis واقعی و پاسخ‌های شبیه‌سازی‌شده ملی‌پیامک، Typecheck، سلامت HTTP، حفظ کلید پس از بازسازی کانتینر و تست‌های مرورگری را اجرا می‌کند. در پایان `--live` با تأیید صریح شما فقط یک پیامک واقعی به شماره خودتان می‌فرستد؛ API Key و کد دریافتی مخفی وارد می‌شوند و در دیتابیس ذخیره نمی‌شوند. هزینه پیامک با حساب خودتان است. پس از خروج، فقط منابع پروژه QA تصادفی همان اجرا حذف می‌شوند.

`RELEASE QA: PASS (including actual OTP delivery)` شرط تأیید نهایی است. بدون `--live` هیچ پیامک واقعی ارسال نمی‌شود و پذیرش درگاه بیرونی انجام نشده است. در صورت خطا، Commit/Push را تا اصلاح علت متوقف کنید. کلید API و OTP را در چت، Git یا فایل لاگ قرار ندهید.
