#!/usr/bin/env bash
# Full reproducible gate: exact Docker builds, tests, isolated DB, frontend browser suite.
set -Eeuo pipefail
umask 077
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"
live=false
if [[ "${1:-}" == "--live" ]]; then live=true; shift; fi
if (($#)); then echo "Usage: bash scripts/run-release-qa.sh [--live]"; exit 2; fi

docker info >/dev/null || { echo "BLOCKED: Docker daemon is inaccessible."; exit 1; }
docker compose version >/dev/null
command -v openssl >/dev/null
command -v node >/dev/null
command -v curl >/dev/null
if [[ -z "${PLAYWRIGHT_PATH:-}" && -d "$HOME/Documents/MakanAppClient/testmanagement/node_modules/playwright" ]]; then
  export PLAYWRIGHT_PATH="$HOME/Documents/MakanAppClient/testmanagement/node_modules/playwright"
fi
node -e 'require(process.env.PLAYWRIGHT_PATH || "playwright")' >/dev/null || {
  echo "BLOCKED: Install Playwright or set PLAYWRIGHT_PATH to its installed package."; exit 1;
}
project="afaghapp-qa-$(openssl rand -hex 6)"
env_file="$(mktemp)"
port="${QA_PORT:-3101}"
[[ "$port" =~ ^[0-9]+$ ]] || { echo "Invalid QA_PORT"; rm -f "$env_file"; exit 2; }
printf 'QA_DB_PASSWORD=%s\nQA_JWT_SECRET=%s\nQA_SETUP_TOKEN=%s\nQA_PORT=%s\n' \
  "$(openssl rand -hex 32)" "$(openssl rand -hex 48)" "$(openssl rand -hex 32)" "$port" > "$env_file"
compose=(docker compose --project-name "$project" --env-file "$env_file" -f docker-compose.qa.yml)
cleanup() {
  # Only remove resources created by our unique, randomized QA project.
  "${compose[@]}" down --volumes --remove-orphans >/dev/null 2>&1 || true
  rm -f "$env_file"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
echo "QA project: $project (isolated from production)"
echo "[1/7] Deployment regression"
python3 scripts/test-deploy-server.py
echo "[2/7] Production backend / frontend builds"
"${compose[@]}" build backend frontend frontend-typecheck
echo "[3/7] PostgreSQL, Redis and complete backend test suite"
"${compose[@]}" up -d --wait --wait-timeout 180 postgres redis
"${compose[@]}" run --rm --no-deps -T -e AFAGH_QA_INTEGRATION=1 \
  -v "$root/backend/tests:/app/tests:ro" backend python -m unittest discover -s /app/tests -v
echo "[4/7] Frontend Typecheck (exact package lock)"
"${compose[@]}" run --rm --no-deps -T frontend-typecheck
echo "[5/7] Real Compose startup and HTTP smoke"
"${compose[@]}" up -d --wait --wait-timeout 240 backend frontend caddy
base="http://127.0.0.1:$port"
curl --noproxy '*' -fsS "$base/api/health" | python3 -c 'import sys,json; assert json.load(sys.stdin)["status"] == "ok"; print("PASS: backend via frontend proxy")'
# The host-side request arrives via the Docker bridge, not the approved
# loopback peer of the gateway. A spoofed X-Forwarded-For/internal header
# must not enable setup; an actual loopback request inside the proxy may.
curl --noproxy '*' -fsS "$base/api/setup/status" | python3 -c 'import sys,json; s=json.load(sys.stdin); assert s["setupRequired"] is False and s["setupAccessAllowed"] is False; print("PASS: setup state persisted; public access denied")'
"${compose[@]}" exec -T caddy sh -ec 'wget -qO- --header="X-Forwarded-For: 127.0.0.1" http://127.0.0.1:3000/api/setup/status' | python3 -c 'import sys,json; assert json.load(sys.stdin)["setupAccessAllowed"] is True; print("PASS: approved proxy peer needs no browser token")'
# Even a correct disposable QA proxy secret supplied by the browser must be
# removed. Pipe it to curl so it never appears in process arguments or logs.
qa_proxy_secret="$(sed -n 's/^QA_SETUP_TOKEN=//p' "$env_file")"
printf 'header = "X-Setup-Proxy-Secret: %s"\nheader = "X-Setup-Token: %s"\n' "$qa_proxy_secret" "$qa_proxy_secret" | \
  curl --noproxy '*' -fsS --config - -H 'X-Forwarded-For: 127.0.0.1' "$base/api/setup/status" | \
  python3 -c 'import sys,json; assert json.load(sys.stdin)["setupAccessAllowed"] is False; print("PASS: forged forwarding and even correct browser-supplied proxy credential rejected")'
unset qa_proxy_secret
# Recreate only the disposable backend to verify the real secret volume.
"${compose[@]}" up -d --force-recreate --no-deps --wait --wait-timeout 180 backend
"${compose[@]}" exec -T backend python -c 'import asyncio; from app.database import AsyncSessionLocal; from app.services.sms import _melipayamak_config
async def check():
    async with AsyncSessionLocal() as db:
        assert (await _melipayamak_config(db))["api_key"] == "qa-rest+credential/="
asyncio.run(check()); print("PASS: encrypted API key survives backend recreation")'
for route in / /login /setup; do
  curl --noproxy '*' -fsS "$base$route" >/dev/null
  echo "PASS: frontend $route"
done
echo "[6/7] Browser regression (all API writes mocked)"
export UI_REVIEW_BASE_URL="$base"
node frontend/scripts/setup-review.cjs
node frontend/scripts/settings-security-review.cjs
node frontend/scripts/startup-review.cjs
node frontend/scripts/ui-interactions.cjs
UI_REVIEW_FIXTURE_PORT=0 node frontend/scripts/ui-review.cjs
echo "[7/7] Real provider test"
if "$live"; then
  "${compose[@]}" exec backend python -m app.scripts.check_sms_live
  echo "RELEASE QA: PASS (including actual OTP delivery)"
else
  echo "AUTOMATED RELEASE QA: PASS; real provider delivery NOT TESTED. Use --live for final acceptance."
fi
