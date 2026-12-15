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

مخزن خصوصی است؛ با حساب دارای دسترسی آن را دریافت کنید یا فایل‌های پروژه را روی سرور کپی کنید. ورود Git را روی خود سرور انجام دهید و توکن را در فایل پروژه یا فرمان ذخیره نکنید.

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

تنظیمات سرویس پیامک را در نصب اولیه وارد کنید. `DEBUG=false` است؛ کد ثابت فقط وقتی فعال می‌شود که خودتان حالت تست پیامک را از نصب یا تنظیمات روشن کنید.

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
git pull --ff-only
bash deploy-server.sh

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
cp "$HOME/.local/state/afaghapp/runtime.conf" "$backup_dir/runtime.conf"
bash deploy-server.sh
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
| فایل کلیدها گم شده | `runtime.conf` همان نصب را از پشتیبان بازیابی کنید؛ کلیدهای جدید نسازید. |

آزمون‌های اسکریپت بدون نصب Docker یا تغییر داده‌های واقعی با `python3 scripts/test-deploy-server.py` اجرا می‌شوند. روی دستگاه توسعه، `start-demo.sh` همچنان محیط محلی مستقل روی پورت ۳۰۰۱ را اجرا می‌کند؛ اسکریپت سرور را روی دستگاه توسعه برای اجرای عادی به کار نبرید.

## منابع رسمی

- [نصب Docker Engine روی Ubuntu](https://docs.docker.com/engine/install/ubuntu/)
- [HTTPS خودکار Caddy و پیش‌نیازهای DNS و شبکه](https://caddyserver.com/docs/automatic-https)
- [گزینهٔ email برای حساب صدور گواهی](https://caddyserver.com/docs/caddyfile/options#email)
