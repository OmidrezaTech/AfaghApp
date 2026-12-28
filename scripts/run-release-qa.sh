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
qa_owner_hash="$(PYTHONPATH="$root/backend" python3 -c 'from app.setup_protocol import create_owner_password_hash; print(create_owner_password_hash("QA-owner-password"))')"
printf 'QA_DB_PASSWORD=%s\nQA_JWT_SECRET=%s\nQA_SETUP_OWNER_PASSWORD_HASH=%s\nQA_PORT=%s\n' \
  "$(openssl rand -hex 32)" "$(openssl rand -hex 48)" \
  "$qa_owner_hash" "$port" > "$env_file"
unset qa_owner_hash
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
echo "QA_STAGE_PASS: web-exact-lock-build"
echo "[3/7] PostgreSQL, Redis and complete backend test suite"
"${compose[@]}" up -d --wait --wait-timeout 180 postgres redis
"${compose[@]}" run --rm --no-deps -T -e AFAGH_QA_INTEGRATION=1 \
  -v "$root/backend/tests:/app/tests:ro" backend python -m unittest discover -s /app/tests -v
echo "[4/7] Frontend Typecheck (exact package lock)"
"${compose[@]}" run --rm --no-deps -T frontend-typecheck
echo "QA_STAGE_PASS: web-exact-lock-typecheck"
echo "[5/7] Real Compose startup and HTTP smoke"
"${compose[@]}" up -d --wait --wait-timeout 240 backend frontend caddy
base="http://127.0.0.1:$port"
curl --noproxy '*' -fsS "$base/api/health" | python3 -c 'import sys,json; assert json.load(sys.stdin)["status"] == "ok"; print("PASS: backend via frontend proxy")'
# No setup token or IP whitelist remains: status is closed permanently after
# setup, regardless of the connection or forwarded headers.
curl --noproxy '*' -fsS "$base/api/setup/status" | python3 -c 'import sys,json; s=json.load(sys.stdin); assert s["setupRequired"] is False and s["setupAccessAllowed"] is False; assert "setupTokenRequired" not in s; print("PASS: completed setup remains closed")'
curl --noproxy '*' -fsS -H 'X-Forwarded-For: 203.0.113.12' -H 'X-Setup-Token: fake' "$base/api/setup/status" | python3 -c 'import sys,json; s=json.load(sys.stdin); assert s["setupRequired"] is False and s["setupAccessAllowed"] is False; print("PASS: changing IP or legacy headers cannot reopen setup")'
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
# Collect every browser suite result even if an independent scenario fails.
# Never allow one suite to mask another or to trigger the real provider test.
browser_failed=0
browser_gate() {
  local name="$1"; shift
  if "$@"; then
    echo "QA_BROWSER_PASS: $name"
  else
    echo "QA_BROWSER_FAIL: $name" >&2
    browser_failed=1
  fi
}
browser_gate setup node frontend/scripts/setup-review.cjs
browser_gate settings-security node frontend/scripts/settings-security-review.cjs
browser_gate startup node frontend/scripts/startup-review.cjs
browser_gate interactions node frontend/scripts/ui-interactions.cjs
browser_gate layout-matrix env UI_REVIEW_FIXTURE_PORT=0 node frontend/scripts/ui-review.cjs
if ((browser_failed)); then echo "BROWSER QA: FAIL"; exit 1; fi
echo "[7/7] Real provider test"
if "$live"; then
  "${compose[@]}" exec backend python -m app.scripts.check_sms_live
  echo "RELEASE QA: PASS (including actual OTP delivery)"
else
  echo "AUTOMATED RELEASE QA: PASS; real provider delivery NOT TESTED. Use --live for final acceptance."
fi
