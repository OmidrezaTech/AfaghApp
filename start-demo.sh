#!/usr/bin/env bash
set -euo pipefail

project_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$project_dir"
if ! docker info >/dev/null 2>&1; then
  if [[ -z "${DOCKER_HOST:-}" && -S /var/run/docker.sock ]]; then
    export DOCKER_HOST=unix:///var/run/docker.sock
  fi
fi
state_dir="${XDG_STATE_HOME:-$HOME/.local/state}/afaghapp"
project_state="$project_dir/.local-data/docker-demo"
if [[ -z "${XDG_STATE_HOME:-}" && -f "$project_state/demo.env" ]]; then
  state_dir="$project_state"
fi
env_file="$state_dir/demo.env"
mkdir -p "$state_dir"
chmod 700 "$state_dir"
if [[ ! -f "$env_file" ]]; then
  umask 077
  printf 'POSTGRES_PASSWORD=%s\nJWT_SECRET=%s\nFRONTEND_PORT=3001\n' \
    "$(openssl rand -hex 32)" "$(openssl rand -hex 48)" > "$env_file"
fi
chmod 600 "$env_file"
compose=(docker compose --env-file "$env_file" -f docker-compose.demo.yml)
if [[ -f "$state_dir/registry.compose.yml" ]]; then
  compose+=(-f "$state_dir/registry.compose.yml")
fi
if [[ "${1:-}" == "--" ]]; then
  shift
  exec "${compose[@]}" "$@"
fi
"${compose[@]}" build
"${compose[@]}" up -d --wait --wait-timeout 180 postgres redis backend
"${compose[@]}" exec -T backend python -m app.scripts.seed_demo
"${compose[@]}" up -d --wait --wait-timeout 120 frontend
port="$(sed -n 's/^FRONTEND_PORT=//p' "$env_file" | tr -d '\r')"
printf '\nآفاق‌اپ: http://127.0.0.1:%s\n' "$port"
printf 'مشتری: 09000000001 | اپراتور مستقل: 09000000002 | اپراتور مؤسسه: 09000000003\nمدیر مؤسسه: 09000000004 | مدیر: 09000000000\nکد ورود محلی: 12345\n'
