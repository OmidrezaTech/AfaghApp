# راه‌اندازی آفاق‌اپ روی سرور Ubuntu

این راهنما برای همین مخزن و Docker Compose آن نوشته شده است. فرمان‌های زیر را با کاربر معمولی سرور اجرا کنید؛ فقط فرمان‌هایی که `sudo` دارند دسترسی مدیر می‌خواهند.

> اگر Docker روی سرورت نصب نیست، از بخش اول شروع کن؛ نصب Docker Engine و افزونه‌ی Compose هم در همین راهنما آمده است. از اسکریپت یک‌خطی `get.docker.com` استفاده نکن؛ خود Docker آن را برای production توصیه نمی‌کند.

## ۱. نصب Docker Engine و Compose روی Ubuntu

این روش برای Ubuntu 22.04، 24.04 و نسخه‌های پشتیبانی‌شده‌ی جدیدتر، Docker را از مخزن رسمی نصب می‌کند. اول فرمان‌های نصب را یک‌جا اجرا کن:

```bash
sudo apt update
sudo apt install -y ca-certificates curl git openssl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc

sudo tee /etc/apt/sources.list.d/docker.sources >/dev/null <<EOF
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: $(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}")
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
EOF

sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo systemctl enable --now docker
sudo docker run --rm hello-world
sudo docker compose version
```

اگر `hello-world` با پیام موفقیت تمام شد، نصب Docker و Compose آماده است. اسکریپت پروژه فرمان `docker` را بدون `sudo` اجرا می‌کند؛ برای اینکه با همان کاربر بتوانی `./start.sh` بزنی، این دو فرمان را اجرا کن و بعد از سرور خارج و دوباره وارد شو:

```bash
sudo usermod -aG docker "$USER"
newgrp docker
docker compose version
```

عضویت در گروه `docker` دسترسی مدیریتی مؤثر روی سرور می‌دهد. اگر نمی‌خواهی این دسترسی را بدهی، باید فرمان‌های Docker را با `sudo` اجرا کنی و اسکریپت راه‌اندازی را متناسب با آن تغییر بدهی.

### اگر دانلود کلید Docker خطای 403 داد

خطای `curl: (22) ... 403` یعنی فایل کلید از میزبان `download.docker.com` به سرور نرسیده است؛ خطای بعدی `chmod: ... No such file` پیامد همین دانلود ناموفق است. روی سرور تازه، به‌جای تکرار همان دانلود، می‌توانی نسخه‌های بسته‌بندی‌شده‌ی Ubuntu را نصب کنی:

```bash
sudo apt update
sudo apt install -y docker.io docker-compose-v2
sudo systemctl enable --now docker
sudo docker run --rm hello-world
sudo docker compose version
```

این روش از مخزن Ubuntu استفاده می‌کند و به کلید `download.docker.com` نیاز ندارد. روی نصب تازه فقط یکی از دو روش نصب را انتخاب کن و بسته‌های Docker CE و Ubuntu را با هم مخلوط نکن؛ راهنمای رسمی Docker هم درباره‌ی احتمال تداخل این بسته‌ها هشدار می‌دهد. بسته‌ی `docker-compose-v2` در مخازن Ubuntu برای نسخه‌های LTS رایج موجود است. اگر `apt` گفت بسته پیدا نشد، خروجی `cat /etc/os-release` و `apt-cache policy docker.io docker-compose-v2` را برای عیب‌یابی نگه دار.

### اگر Docker Hub خطای 403 می‌دهد

در بعضی شبکه‌ها endpoint رجیستری Docker Hub با `403 Forbidden` پاسخ می‌دهد. در این پروژه، imageهای PostgreSQL، Redis، Python و Node از نسخه‌های رسمی Docker در Amazon ECR Public دریافت می‌شوند تا build اصلی به Docker Hub وابسته نباشد. روی همین سرور، pull این دو image هم با موفقیت بررسی شده است:

```bash
docker pull public.ecr.aws/docker/library/redis:7-alpine
docker pull public.ecr.aws/docker/library/postgres:16-alpine
```

سرویس Caddy از رجیستری عمومی ECR دریافت می‌شود تا برای اجرای HTTPS به Docker Hub وابسته نباشد. در صورت نیاز می‌توان image را جداگانه دریافت کرد:

```bash
docker pull public.ecr.aws/docker/library/caddy:2-alpine
```

## ۲. آماده‌سازی سرور

برای سرور جدید، رکوردهای DNS دامنه‌ی `afaghapp.ir` را در پنل آروان تنظیم کنید. مقدار IP را با IP عمومی همین سرور جایگزین کنید:

| نوع | نام | مقدار |
|---|---|---|
| A | `@` | `37.32.8.23` |
| A | `www` | `37.32.8.23` |

اگر از CDN آروان استفاده می‌کنید، مقدار هر دو رکورد A را IP مبدأ یعنی `37.32.8.23` بگذارید و ابر هر دو رکورد `@` و `www` را روشن کنید. در تنظیم مبدأ CDN نیز IP مستقیم `37.32.8.23` را وارد کنید؛ از `185.143.233.132` که IP لبه‌ی CDN است به‌عنوان مبدأ استفاده نکنید. Host و SNI مبدأ باید `afaghapp.ir` باشند و اتصال HTTPS به مبدأ روی پورت `443` انجام شود. Caddy برای `www` به‌صورت خودکار به دامنه‌ی اصلی هدایت می‌کند.

رکورد `MX` فقط وقتی لازم است که روی دامنه سرویس ایمیل دارید؛ آن را از اطلاعات سرویس‌دهنده‌ی ایمیل بگیرید و به IP وب‌سرور اشاره ندهید. اگر برای دامنه رکورد `AAAA` دارید ولی سرور IPv6 عمومی ندارد، آن را حذف کنید تا مرورگرها به IPv6 نامعتبر هدایت نشوند. تا وقتی رکورد `A` به این سرور نرسد، Caddy نمی‌تواند گواهی عمومی دامنه را بگیرد.

در فایروال پنل شرکت میزبان، دسترسی ورودی پورت‌های `80/tcp` و `443/tcp` را باز کنید. پورت‌های `3000`، `8000`، `5433` و `6379` برای اینترنت عمومی نیستند؛ در پیکربندی فعلی فقط روی loopback سرور منتشر می‌شوند. Docker ممکن است قواعد UFW را برای پورت‌های منتشرشده دور بزند؛ پس انتشار پورت‌ها را در Compose هم محدود نگه دارید.

## ۳. دریافت پروژه و اولین اجرا

```bash
mkdir -p ~/apps
cd ~/apps
git clone https://github.com/OmidrezaTech/AfaghApp.git
cd AfaghApp
chmod +x start.sh
./start.sh
```

اجرای اول کلیدهای تصادفی `POSTGRES_PASSWORD` و `JWT_SECRET` را خارج از پوشه‌ی پروژه، در `~/.local/state/afaghapp/runtime.conf` می‌سازد و دسترسی فایل را محدود می‌کند. فایل را حذف نکنید؛ برای رمزگذاری توکن‌ها و اتصال دیتابیس لازم است. همین اجرا imageها را می‌سازد و سرویس‌های دیتابیس، Redis، بک‌اند و فرانت‌اند را بالا می‌آورد. اولین build بسته به سرعت اینترنت سرور چند دقیقه طول می‌کشد.

## ۴. وصل کردن دامنه و HTTPS

اسکریپت تنظیمات پیش‌فرض دامنه و IP این سرور را در فایل امن اجرا قرار می‌دهد. برای بررسی یا تغییر، فایل را باز کنید:

```bash
nano ~/.local/state/afaghapp/runtime.conf
```

مقادیر باید این‌ها باشند:

```dotenv
DOMAIN=afaghapp.ir
SERVER_IP=37.32.8.23
SITE_URL=https://afaghapp.ir
```

فایل را ذخیره کنید و اجرا را دوباره انجام دهید:

```bash
cd ~/apps/AfaghApp
./start.sh
```

اگر رکورد DNS به سرور رسیده باشد و پورت‌های ۸۰ و ۴۴۳ از اینترنت قابل‌دسترسی باشند، Caddy گواهی HTTPS دامنه را خودکار می‌گیرد و تمدید می‌کند. آدرس اصلی `https://afaghapp.ir` است. برای آزمایش اولیه، باز کردن `http://37.32.8.23` به دامنه‌ی امن هدایت می‌شود. پورت برنامه‌ی `3000` فقط روی خود سرور در دسترس می‌ماند و از پشت Caddy سرو می‌شود.

برای مدیریت DNS دامنه، رکوردهای بالا را در پنل ثبت‌کننده اعمال کنید. Caddy برای گواهی عمومی به DNS صحیح و دسترسی بیرونی به پورت‌های ۸۰ و ۴۴۳ نیاز دارد.

## ۵. نصب اولیه‌ی مالک و پیامک

در مرورگر، `https://afaghapp.ir` را باز کنید. صفحه‌ی راه‌اندازی اولیه، نام و نام خانوادگی و شماره‌ی همراه مالک و حالت آزمایشی یا اتصال ملی‌پیامک را می‌گیرد. تنظیمات SMS در همان مرحله وارد می‌شوند و رمز پیامکی فقط به‌صورت امن در پایگاه داده نگهداری می‌شود.

اگر حالت آزمایشی را انتخاب کردید، کد OTP آزمایشی در پاسخ/محیط راه‌اندازی نمایش داده می‌شود؛ پس از تکمیل نصب و ورود مالک، سرویس واقعی را از پنل پیامک تنظیم و آزمایش کنید. قبل از استفاده‌ی عمومی، حالت آزمایشی را خاموش و ارسال OTP واقعی را بررسی کنید.

## ۶. بررسی وضعیت و عیب‌یابی

```bash
cd ~/apps/AfaghApp
docker compose -f docker-compose.yml -f docker-compose.production.yml ps
docker compose -f docker-compose.yml -f docker-compose.production.yml logs --tail=150 backend frontend postgres redis
docker compose -f docker-compose.yml -f docker-compose.production.yml logs --tail=100 caddy
curl -fsS http://127.0.0.1:8000/api/health
```

لاگ فایل بک‌اند روی سرور در `~/apps/AfaghApp/logs/backend/backend.log` قرار می‌گیرد.

| نشانه | بررسی |
|---|---|
| `POSTGRES_PASSWORD` یا `JWT_SECRET` تنظیم نشده | از `./start.sh` استفاده کنید؛ اجرای مستقیم `docker compose up` این متغیرها را بارگذاری نمی‌کند. |
| پورت `80` یا `443` اشغال است | `sudo ss -ltnp | grep -E ':(80|443)\\b'` را اجرا و سرویس وب دیگری را بررسی کنید. |
| Caddy گواهی نمی‌گیرد | رکورد DNS، باز بودن پورت‌های پنل میزبان، مقدار `DOMAIN` و لاگ Caddy را بررسی کنید. |
| build فرانت/بک‌اند fail می‌شود | لاگ کامل build را نگه دارید؛ خطای DNS/دانلود dependency را از خطای کد جدا کنید. در صورت خطای DNS سرور، resolver و دسترسی خروجی 443 را بررسی کنید. |
| ظاهر سایت باز می‌شود ولی API یا گفتگو وصل نیست | از دامنه‌ی HTTPS استفاده کنید و لاگ‌های `frontend`, `backend`, `caddy` را ببینید؛ آدرس Socket.IO از همان دامنه عبور می‌کند. |

برای نمایش خطاهای build با جزئیات:

```bash
./prepare-backend-wheels.sh
docker compose -f docker-compose.yml -f docker-compose.production.yml build --progress=plain backend frontend
```

اگر build بک‌اند با `Temporary failure in name resolution` برای `files.pythonhosted.org` متوقف شد، DNS عمومی `8.8.8.8` را کورکورانه تنظیم نکن؛ ممکن است شبکه‌ی VPS آن را مسدود کرده باشد. اول resolver واقعی میزبان را پیدا و دسترسی میزبان و کانتینر را جداگانه بررسی کن:

```bash
echo '--- DNS میزبان ---'
getent ahostsv4 files.pythonhosted.org || true
echo '--- resolverهای systemd ---'
resolvectl dns 2>/dev/null || true
echo '--- resolv.conf ---'
cat /etc/resolv.conf
```

اگر میزبان IP می‌گیرد ولی کانتینر resolve نمی‌کند، دریافت wheelهای Python را روی خود میزبان انجام بده تا مرحله‌ی نصب داخل Docker به اینترنت نیاز نداشته باشد. روی Ubuntu اگر pip نصب نیست:

```bash
apt-get update
apt-get install -y python3-pip
./prepare-backend-wheels.sh
./start.sh
```

اسکریپت wheelها را برای Python 3.12 و معماری VPS می‌گیرد؛ `start.sh` نیز همین کار را خودکار پیش از build انجام می‌دهد. Dockerfile بک‌اند سپس فقط از wheelهای محلی نصب می‌کند. اگر دریافت wheelها روی میزبان هم شکست خورد، mirror/proxy Python مورد پشتیبانی شرکت میزبان را تنظیم کن. این راه مشکل نصب وابستگی‌های فرانت‌اند از npm را پوشش نمی‌دهد؛ اگر build فرانت‌اند هم خطای DNS داد، لاگ همان مرحله را جداگانه بررسی کن.

## ۷. به‌روزرسانی و پشتیبان‌گیری

به‌روزرسانی کد:

```bash
cd ~/apps/AfaghApp
git pull --ff-only
./start.sh
```

پشتیبان پایگاه داده:

```bash
docker compose -f docker-compose.yml -f docker-compose.production.yml exec -T postgres \
  pg_dump -U afaq afaq_db > "$HOME/afaghapp-db-$(date +%F).sql"
```

پوشه‌ی `backend/uploads` به volume پایدار Docker وصل است؛ فایل‌های آپلودی را هم جداگانه پشتیبان بگیرید. `docker compose down` سرویس‌ها را متوقف می‌کند ولی volumeها را نگه می‌دارد. از `docker compose down -v` استفاده نکنید؛ این دستور volumeهای حاوی دیتابیس و آپلودها را حذف می‌کند.

## یادداشت‌های پیکربندی

- حالت `DEBUG` در Compose خاموش است؛ OTP آزمایشی را فقط از صفحه نصب/تنظیمات آگاهانه فعال کنید.
- برنامه هنگام شروع، جدول‌ها و migrationهای سبک خودش را اجرا می‌کند.
- دیتابیس و Redis به اینترنت عمومی منتشر نشده‌اند.
- Compose production سورس بک‌اند را داخل کانتینر mount نمی‌کند؛ کد از image اجرا می‌شود و آپلود و لاگ روی فضای پایدار می‌مانند.
- این راهنما تضمین خودکار پشتیبان خارج از سرور یا پایش uptime فراهم نمی‌کند؛ نسخه‌ی پشتیبان را به فضای جدا از همین VPS منتقل کنید.

## منابع رسمی

- [نصب Docker Engine روی Ubuntu](https://docs.docker.com/engine/install/ubuntu/)
- [اجرای Docker Compose در production](https://docs.docker.com/compose/how-tos/production/)
- [بهترین روش مدیریت متغیرهای Compose](https://docs.docker.com/compose/how-tos/environment-variables/best-practices/)
