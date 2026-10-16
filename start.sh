#!/usr/bin/env bash
set -euo pipefail

# Keep deployment secrets outside the checkout and readable only by this user.
state_dir="${XDG_STATE_HOME:-$HOME/.local/state}/afaghapp"
secret_file="$state_dir/runtime.conf"
mkdir -p "$state_dir"
chmod 700 "$state_dir"
if [[ ! -f "$secret_file" ]]; then
  umask 077
  printf 'POSTGRES_PASSWORD=%s\nJWT_SECRET=%s\nDEBUG=false\nFRONTEND_PORT=3000\n' \
    "$(openssl rand -hex 32)" "$(openssl rand -hex 48)" > "$secret_file"
fi
chmod 600 "$secret_file"
set -a
# Values are generated as hex and are safe to source.
source "$secret_file"
set +a
export FRONTEND_PORT=3000
mkdir -p logs/backend
chmod 700 logs logs/backend
# Start the existing database volume, then rotate its local account password.
# This keeps existing data while removing the checked-in/default credential.
docker compose up -d postgres redis
db_ready=false
for attempt in {1..60}; do
  if docker compose exec -T postgres pg_isready -U afaq >/dev/null 2>&1; then db_ready=true; break; fi
  sleep 2
done
if [[ "$db_ready" != true ]]; then
  echo "پایگاه داده آماده نشد؛ وضعیت را با docker compose ps بررسی کنید." >&2
  exit 1
fi
docker compose exec -T postgres psql -U afaq -d afaq_db -v ON_ERROR_STOP=1 \
  -c "ALTER ROLE afaq WITH PASSWORD '$POSTGRES_PASSWORD';" >/dev/null
if ! docker compose up -d --build; then
  echo "اگر پورت 3000 اشغال است، docker ps --filter publish=3000 را برای پیدا کردن سرویس اشغال‌کننده اجرا کنید." >&2
  exit 1
fi
printf '\nآفاق‌اپ: http://localhost:%s\nلاگ بک‌اند: logs/backend/backend.log\n' "$FRONTEND_PORT"
