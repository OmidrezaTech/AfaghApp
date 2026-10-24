#!/usr/bin/env bash
set -euo pipefail

# Keep deployment secrets outside the checkout and readable only by this user.
state_dir="${XDG_STATE_HOME:-$HOME/.local/state}/afaghapp"
secret_file="$state_dir/runtime.conf"
mkdir -p "$state_dir"
chmod 700 "$state_dir"
if [[ ! -f "$secret_file" ]]; then
  umask 077
  printf 'POSTGRES_PASSWORD=%s\nJWT_SECRET=%s\nDEBUG=false\nFRONTEND_PORT=3000\nDOMAIN=afaghapp.ir\nSERVER_IP=37.152.190.18\nSITE_URL=https://afaghapp.ir\n' \
    "$(openssl rand -hex 32)" "$(openssl rand -hex 48)" > "$secret_file"
fi
chmod 600 "$secret_file"
set -a
# Values are generated as hex and are safe to source.
source "$secret_file"
set +a
export FRONTEND_PORT=3000
# Upgrade placeholder values from the earlier deployment guide to this server's real domain.
if [[ "${DOMAIN:-}" == "app.example.com" || "${DOMAIN:-}" == "example.com" ]]; then
  DOMAIN=afaghapp.ir
fi
if [[ "${SITE_URL:-}" == "https://app.example.com" || "${SITE_URL:-}" == "https://example.com" ]]; then
  SITE_URL=https://afaghapp.ir
fi
export DOMAIN="${DOMAIN:-afaghapp.ir}"
export SERVER_IP="${SERVER_IP:-37.152.190.18}"
export SITE_URL="${SITE_URL:-https://${DOMAIN}}"
compose_files=(-f docker-compose.yml -f docker-compose.production.yml)
compose=(docker compose "${compose_files[@]}")
mkdir -p logs/backend
chmod 700 logs logs/backend
# Download Python wheels through the host network. This avoids DNS failures inside Docker builds.
bash ./prepare-backend-wheels.sh
# Start the existing database volume, then rotate its local account password.
# This keeps existing data while removing the checked-in/default credential.
"${compose[@]}" up -d postgres redis
db_ready=false
for attempt in {1..60}; do
  if "${compose[@]}" exec -T postgres pg_isready -U afaq >/dev/null 2>&1; then db_ready=true; break; fi
  sleep 2
done
if [[ "$db_ready" != true ]]; then
  echo "پایگاه داده آماده نشد؛ وضعیت را با docker compose ps بررسی کنید." >&2
  exit 1
fi
"${compose[@]}" exec -T postgres psql -U afaq -d afaq_db -v ON_ERROR_STOP=1 \
  -c "ALTER ROLE afaq WITH PASSWORD '$POSTGRES_PASSWORD';" >/dev/null
if [[ -n "${DOMAIN:-}" ]]; then
  compose_args=(--profile https)
else
  compose_args=()
fi
if ! "${compose[@]}" "${compose_args[@]}" up -d --build; then
  echo "اگر پورت 3000 اشغال است، docker ps --filter publish=3000 را برای پیدا کردن سرویس اشغال‌کننده اجرا کنید." >&2
  exit 1
fi
if [[ -n "${DOMAIN:-}" ]]; then
  printf '\nآفاق‌اپ: https://%s\n' "$DOMAIN"
else
  printf '\nآفاق‌اپ: http://localhost:%s (فقط روی خود سرور)\n' "$FRONTEND_PORT"
fi
printf 'لاگ بک‌اند: logs/backend/backend.log\n'
