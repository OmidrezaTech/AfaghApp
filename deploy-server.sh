#!/usr/bin/env bash
# Ubuntu server deployment. Run --help for DNS prerequisites and maintenance commands.
set -Eeuo pipefail
umask 077

project_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$project_dir"
state_dir="${AFAGH_STATE_DIR:-${XDG_STATE_HOME:-$HOME/.local/state}/afaghapp}"
secret_file="$state_dir/runtime.conf"
domain="${DOMAIN:-}"
email="${ACME_EMAIL:-}"
server_ip=""
setup_action=none
mode=deploy
install_packages=true

info() { printf '\n%s\n' "$*"; }
die() { printf '\nخطا: %s\n' "$*" >&2; exit 1; }
usage() {
  cat <<'EOF'
استقرار آفاق‌اپ با Docker و HTTPS خودکار روی سرور Ubuntu

  bash deploy-server.sh [--manual] [--domain afaghapp.ir] [--email OmidrezaTech@gmail.com]
                        [--server-ip YOUR_SERVER_IPV4] [--setup-owner|--close-setup]
  bash deploy-server.sh --manual             استقرار با Docker و ابزارهای نصب‌شده
  bash deploy-server.sh --check              بررسی بدون نصب یا اجرای سرویس‌ها
  bash deploy-server.sh -- ps                وضعیت سرویس‌ها
  bash deploy-server.sh -- logs --tail=100 caddy
  bash deploy-server.sh -- stop              توقف بدون حذف داده‌ها

پیش از استقرار: رکورد A دامنه و www را به IP سرور وصل کنید، رکورد AAAA
نامعتبر را حذف کنید و پورت‌های 80/tcp و 443/tcp را در پنل میزبان باز کنید.
--server-ip تطبیق رکوردهای IPv4 را هم بررسی می‌کند؛ 443/udp برای HTTP/3 اختیاری است.
--setup-owner رمز عبور واقعی مدیر را به‌صورت مخفی دریافت می‌کند؛ برای Setup بدون آی‌پی یا توکن.
--close-setup مجوز اولیه را حذف می‌کند؛ رمز ورود حساب موجود تغییر نمی‌کند.
در اجرای عادی، Docker در صورت نبودن از مخزن رسمی روی Ubuntu نصب می‌شود.
در حالت --manual، Docker Compose، curl، openssl، getent و ss باید آماده باشند.
کلیدها در ~/.local/state/afaghapp/runtime.conf باقی می‌مانند؛ آن را حذف نکنید.
EOF
}

while (($#)); do
  case "$1" in
    --domain|--email|--server-ip)
      (($# >= 2)) || die "مقدار $1 وارد نشده است."
      case "$1" in
        --domain) domain="$2" ;;
        --email) email="$2" ;;
        --server-ip) server_ip="$2" ;;
      esac
      shift 2 ;;
    --setup-owner|--close-setup)
      [[ "$setup_action" == none ]] || die "فقط یکی از گزینه‌های --setup-owner و --close-setup مجاز است."
      setup_action="$1"; shift ;;
    --manual) install_packages=false; shift ;;
    --check) mode=check; shift ;;
    --help|-h) usage; exit 0 ;;
    --)
      [[ "$mode" != check ]] || die "--check با فرمان اجرایی Compose ترکیب نمی‌شود."
      mode=compose; shift; break ;;
    *) die "گزینه ناشناخته: $1 (راهنما: --help)" ;;
  esac
done
[[ "$mode" != compose || $# -gt 0 ]] || die "فرمان Compose بعد از -- لازم است."
[[ "$setup_action" == none || "$mode" == deploy ]] || die "تنظیم رمز اولیه فقط در حالت استقرار مجاز است."

# Read generated dotenv values as data, never execute the file as shell code.
stored_value() {
  if [[ -f "$secret_file" ]]; then
    sed -n "s/^$1=//p" "$secret_file" | tail -n 1 | tr -d '\r'
  fi
}
domain="${domain:-$(stored_value DOMAIN)}"
email="${email:-$(stored_value ACME_EMAIL)}"
domain="${domain:-afaghapp.ir}"
domain="${domain,,}"
email="${email:-OmidrezaTech@gmail.com}"
[[ ${#domain} -le 253 && "$domain" == *.* ]] || die "نام دامنه معتبر نیست."
IFS='.' read -ra labels <<< "$domain"
for label in "${labels[@]}"; do
  [[ "$label" =~ ^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$ ]] || die "دامنه را بدون https://، مسیر یا پورت وارد کنید."
done
[[ "$domain" != *. ]] || die "نقطه انتهای دامنه را حذف کنید."
[[ "$email" =~ ^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$ ]] || die "ایمیل SSL معتبر نیست."
if [[ -n "$server_ip" ]]; then
  [[ "$server_ip" =~ ^[0-9]{1,3}(\.[0-9]{1,3}){3}$ ]] || die "--server-ip باید IPv4 عمومی سرور باشد."
  IFS='.' read -ra octets <<< "$server_ip"
  for octet in "${octets[@]}"; do
    ((10#$octet <= 255)) || die "IPv4 معتبر نیست."
  done
fi
export DOMAIN="$domain" ACME_EMAIL="$email"
# The persisted credentials, rather than unrelated shell variables, own this stack.
unset POSTGRES_PASSWORD JWT_SECRET DOCS_PASSWORD SETUP_TOKEN SETUP_ALLOWED_IP SETUP_OWNER_PASSWORD_HASH

root_cmd=()
as_root() {
  if ((EUID != 0)) && ((${#root_cmd[@]} == 0)); then
    command -v sudo >/dev/null || die "برای نصب، کاربر root یا sudo لازم است."
    root_cmd=(sudo)
  fi
  "${root_cmd[@]}" "$@"
}

install_docker() {
  [[ -f /etc/os-release ]] || die "نصب خودکار فقط روی Ubuntu پشتیبانی می‌شود."
  # shellcheck source=/dev/null
  source /etc/os-release
  [[ "$ID" == ubuntu ]] || die "Docker و Compose را مطابق DEPLOY-UBUNTU.md نصب کنید."
  case "${UBUNTU_CODENAME:-$VERSION_CODENAME}" in
    jammy|noble|resolute|stonking) ;;
    *) die "این نسخه Ubuntu در نصب خودکار پشتیبانی نمی‌شود؛ Docker را دستی نصب کنید." ;;
  esac
  local package
  for package in docker.io docker-compose docker-compose-v2 docker-doc docker-buildx podman-docker containerd runc; do
    if [[ "$(dpkg-query -W -f='${Status}' "$package" 2>/dev/null || true)" == 'install ok installed' ]]; then
      die "بستهٔ $package از قبل نصب است؛ نصب Docker آن را خودکار حذف نمی‌کند. راهنمای استقرار را ببینید."
    fi
  done
  info "نصب Docker Engine و Compose از مخزن رسمی Docker…"
  as_root apt-get update
  as_root apt-get install -y ca-certificates curl openssl
  as_root install -m 0755 -d /etc/apt/keyrings
  as_root curl -fsSL --retry 3 https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  as_root chmod a+r /etc/apt/keyrings/docker.asc
  as_root tee /etc/apt/sources.list.d/docker.sources >/dev/null <<EOF
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: ${UBUNTU_CODENAME:-$VERSION_CODENAME}
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
EOF
  as_root apt-get update
  as_root apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
  as_root systemctl enable --now docker
}

if ! command -v docker >/dev/null; then
  [[ "$mode" == deploy && "$install_packages" == true ]] ||
    die "Docker و افزونهٔ Compose را مطابق DEPLOY-UBUNTU.md روی سرور نصب کنید."
  install_docker
fi
docker_cmd=(docker)
if ! "${docker_cmd[@]}" info >/dev/null 2>&1; then
  if [[ -z "${DOCKER_HOST:-}" && -S /var/run/docker.sock ]]; then
    docker_cmd=(docker --host unix:///var/run/docker.sock)
  fi
  if ! "${docker_cmd[@]}" info >/dev/null 2>&1; then
    if ((EUID != 0)) && command -v sudo >/dev/null; then
      docker_cmd=(sudo "${docker_cmd[@]}")
    fi
    "${docker_cmd[@]}" info >/dev/null 2>&1 || die "Docker daemon در دسترس نیست؛ sudo systemctl start docker را بررسی کنید."
  fi
fi
"${docker_cmd[@]}" compose version >/dev/null 2>&1 || die "افزونه Docker Compose نصب نیست؛ راهنمای استقرار را ببینید."
compose=("${docker_cmd[@]}" compose --project-name afaghapp --env-file "$secret_file" -f "$project_dir/docker-compose.production.yml")

if [[ "$mode" == compose ]]; then
  [[ -f "$secret_file" ]] || die "ابتدا برنامه را نصب کنید یا runtime.conf را از پشتیبان برگردانید."
  exec "${compose[@]}" "$@"
fi

for dependency in curl openssl getent ss; do
  if ! command -v "$dependency" >/dev/null; then
    if [[ "$mode" == deploy && "$install_packages" == true ]]; then
      as_root apt-get update
      as_root apt-get install -y ca-certificates curl openssl libc-bin iproute2
      break
    fi
    die "ابزار $dependency روی سرور لازم است. پیش‌نیازهای DEPLOY-UBUNTU.md را ببینید."
  fi
done

check_dns() {
  local host addresses address
  for host in "$domain" "www.$domain"; do
    addresses="$(getent ahostsv4 "$host" | awk '{print $1}' | sort -u)" || die "رکورد A برای $host پیدا نشد. DNS را به سرور وصل کنید."
    [[ -n "$addresses" ]] || die "رکورد A برای $host پیدا نشد."
    info "DNS $host: ${addresses//$'\n'/, }"
    if [[ -n "$server_ip" ]]; then
      while IFS= read -r address; do
        [[ "$address" == "$server_ip" ]] || die "رکورد $host هنوز به $address می‌رسد، نه $server_ip. DNS/CDN را بررسی کنید."
      done <<< "$addresses"
    fi
  done
}

check_ports() {
  local id owner service owned_caddy=""
  while IFS= read -r id; do
    [[ -n "$id" ]] || continue
    owner="$("${docker_cmd[@]}" inspect --format '{{index .Config.Labels "com.docker.compose.project"}}' "$id")"
    service="$("${docker_cmd[@]}" inspect --format '{{index .Config.Labels "com.docker.compose.service"}}' "$id")"
    [[ "$owner" == afaghapp && "$service" == caddy ]] || die "پورت وب در اختیار کانتینر $id است؛ قبل از استقرار پورت 80/443 را آزاد کنید."
    owned_caddy="$id"
  done < <("${docker_cmd[@]}" ps -q --filter publish=80 --filter publish=443 --filter publish=443/udp)
  if [[ -z "$owned_caddy" ]] && [[ -n "$(ss -H -ltn '( sport = :80 or sport = :443 )')$(ss -H -lun 'sport = :443')" ]]; then
    die "پورت 80 یا 443 اشغال است؛ سرویس وب موجود را بررسی کنید. هیچ سرویسی متوقف نشد."
  fi
}

check_dns
check_ports
if [[ "$mode" == check ]]; then
  # Validate interpolation without creating a secret file or starting containers.
  # A temporary env file also works when sudo does not inherit shell variables.
  (
    check_config="$(mktemp)"
    trap 'rm -f -- "$check_config"' EXIT
    printf 'POSTGRES_PASSWORD=check-only\nJWT_SECRET=check-only\nSETUP_OWNER_PASSWORD_HASH=\nDOMAIN=%s\nACME_EMAIL=%s\n' \
      "$domain" "$email" > "$check_config"
    "${docker_cmd[@]}" compose --project-name afaghapp --env-file "$check_config" \
      -f "$project_dir/docker-compose.production.yml" config --quiet
  )
  info "بررسی تنظیمات و پورت‌های محلی موفق بود. دامنه: $domain | ایمیل SSL: $email"
  info "این بررسی گواهی صادر نمی‌کند؛ DNS باید به همین سرور برسد و پورت‌های وب از اینترنت باز باشند."
  exit 0
fi

if [[ ! -f "$secret_file" ]] && "${docker_cmd[@]}" volume inspect afaghapp_postgres_data >/dev/null 2>&1; then
  die "دیتابیس قبلی وجود دارد ولی runtime.conf پیدا نشد. ابتدا فایل کلیدهای قبلی را بازیابی کنید."
fi
postgres_password="$(stored_value POSTGRES_PASSWORD)"
jwt_secret="$(stored_value JWT_SECRET)"
docs_password="$(stored_value DOCS_PASSWORD)"
owner_hash="$(stored_value SETUP_OWNER_PASSWORD_HASH)"
if [[ -f "$secret_file" ]]; then
  [[ "$postgres_password" =~ ^[a-fA-F0-9]{32,128}$ && "$jwt_secret" =~ ^[a-fA-F0-9]{64,}$ ]] \
    && ((${#jwt_secret} <= 256)) || die "کلیدهای runtime.conf ناقص یا نامعتبرند؛ فایل قبلی را بازیابی کنید."
else
  postgres_password="$(openssl rand -hex 32)"
  jwt_secret="$(openssl rand -hex 48)"
fi
if [[ -z "$docs_password" ]]; then
  docs_password="$(openssl rand -hex 32)"
fi
[[ "$docs_password" =~ ^[a-fA-F0-9]{64}$ ]] || die "رمز Swagger در runtime.conf باید ۶۴ کاراکتر هگز باشد."
# Existing deployments need no new credential. Only the operator can
# authorize a fresh setup using the same password the owner will use to log in.
case "$setup_action" in
  --setup-owner)
    command -v python3 >/dev/null || die "برای تنظیم رمز مدیر Python 3 لازم است."
    owner_hash="$(python3 "$project_dir/scripts/set-setup-password.py")" || die "تعیین رمز مدیر انجام نشد."
    [[ -n "$owner_hash" ]] || die "هش رمز مدیر ایجاد نشد."
    ;;
  --close-setup) owner_hash="" ;;
esac
if [[ -n "$owner_hash" ]]; then
  [[ "$owner_hash" =~ ^pbkdf2_sha256:600000:[a-f0-9]{32}:[a-f0-9]{64}$ ]] || die "هش رمز مدیر نامعتبر است؛ --setup-owner را اجرا کنید."
fi
setup_prepared=false
[[ -z "$owner_hash" ]] || setup_prepared=true
mkdir -p "$state_dir"
chmod 700 "$state_dir"
temporary_config="$(mktemp "$state_dir/.runtime.XXXXXX")"
printf 'POSTGRES_PASSWORD=%s\nJWT_SECRET=%s\nDOCS_PASSWORD=%s\nSETUP_OWNER_PASSWORD_HASH=%s\nDOMAIN=%s\nACME_EMAIL=%s\nSITE_URL=https://%s\n' \
  "$postgres_password" "$jwt_secret" "$docs_password" "$owner_hash" "$domain" "$email" "$domain" > "$temporary_config"
chmod 600 "$temporary_config"
mv -f "$temporary_config" "$secret_file"
unset postgres_password jwt_secret docs_password owner_hash

"${compose[@]}" config --quiet
info "ساخت نسخهٔ production؛ داده‌های قبلی حفظ می‌شوند…"
"${compose[@]}" build backend frontend
# Older releases kept the SMS encryption key in the backend container layer.
# Copy it to the new durable volume before Compose may recreate that container.
old_backend="$("${compose[@]}" ps -a -q backend)"
if [[ -n "$old_backend" ]]; then
  secrets_mount="$("${docker_cmd[@]}" inspect --format '{{range .Mounts}}{{if eq .Destination "/app/secrets"}}{{.Name}}{{end}}{{end}}' "$old_backend")"
  if [[ -z "$secrets_mount" ]]; then
    (
      legacy_key="$(mktemp "$state_dir/.sms-key.XXXXXX")"
      trap 'rm -f -- "$legacy_key"' EXIT
      if "${docker_cmd[@]}" cp "$old_backend:/app/secrets/sms-settings.key" - 2>/dev/null | tar -xO > "$legacy_key"; then
        chmod 600 "$legacy_key"
        info "انتقال کلید رمزگشایی پیشین پیامک به volume ماندگار…"
        "${compose[@]}" run --rm --no-deps -T backend python -c '
import os, sys
from pathlib import Path
from cryptography.fernet import Fernet
key = sys.stdin.buffer.read()
Fernet(key)
path = Path("/app/secrets/sms-settings.key")
try:
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
except FileExistsError:
    if path.read_bytes() != key:
        sys.exit("SMS encryption key conflict; deployment stopped")
else:
    with os.fdopen(fd, "wb") as f:
        f.write(key)
' < "$legacy_key"
      else
        info "کلید قدیمی در کانتینر پیدا نشد؛ اگر کلید API قبلی دیگر خوانده نمی‌شود، آن را دوباره از پنل ثبت کنید."
      fi
    )
  fi
fi
"${compose[@]}" run --rm --no-deps caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
info "راه‌اندازی و انتظار برای سلامت سرویس‌ها…"
"${compose[@]}" up -d --wait --wait-timeout 240

info "بررسی گواهی معتبر HTTPS برای $domain و www؛ ممکن است چند دقیقه طول بکشد…"
deadline=$((SECONDS + 180))
while ((SECONDS < deadline)); do
  if curl --noproxy '*' --resolve "$domain:443:127.0.0.1" --fail --silent \
      --connect-timeout 3 --max-time 8 "https://$domain/api/health" >/dev/null 2>&1 \
    && curl --noproxy '*' --resolve "www.$domain:443:127.0.0.1" --fail --silent \
      --connect-timeout 3 --max-time 8 "https://www.$domain/" >/dev/null 2>&1; then
    info "آفاق‌اپ آماده است: https://$domain"
    printf 'نصب اولیهٔ مالک: https://%s/setup\nایمیل SSL: %s\nکلیدهای اجرا: %s\n' "$domain" "$email" "$secret_file"
    if [[ "$setup_prepared" == true ]]; then
      info "Setup بدون توکن و بدون محدودیت آی‌پی آماده است؛ همان رمز مدیر تعیین‌شده روی سرور را وارد کنید."
    elif [[ "$setup_action" != --close-setup ]]; then
      info "اگر مالک هنوز ثبت نشده، برای تعیین رمز مدیر و فعال‌کردن Setup، --setup-owner را اجرا کنید."
    fi
    exit 0
  fi
  sleep 3
done
die "سرویس‌ها اجرا شدند ولی HTTPS هنوز تأیید نشد. DNS هر دو نام، رکورد AAAA و پورت‌های 80/443 را بررسی کنید؛ لاگ: bash deploy-server.sh -- logs --tail=100 caddy"
