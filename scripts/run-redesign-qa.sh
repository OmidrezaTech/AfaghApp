#!/usr/bin/env bash
# Redesign acceptance aggregator. Never runs production, real SMS, or live payments.
# Web/API only; exact-lock Docker build can verify web when local npm is unavailable.
set -uo pipefail
umask 077
cd "$(dirname "${BASH_SOURCE[0]}")/.." || exit 2
if (($#)); then echo "Usage: bash scripts/run-redesign-qa.sh"; exit 2; fi
log_dir="$(mktemp -d "${TMPDIR:-/tmp}/afagh-redesign-qa.XXXXXXXX")" || exit 2
summary="$log_dir/summary.tsv"
printf 'gate\tstatus\tdetails\n' > "$summary"
failed=0
blocked=0

record() {
  printf '%s\t%s\t%s\n' "$1" "$2" "$3" >> "$summary"
  printf '%-34s %-9s %s\n' "$1" "$2" "$3"
  case "$2" in FAIL) ((failed+=1));; BLOCKED) ((blocked+=1));; esac
}
gate() {
  local name="$1"; shift
  if "$@" > "$log_dir/$name.log" 2>&1; then
    record "$name" PASS "$name.log"
    return 0
  else
    record "$name" FAIL "$name.log"
    return 1
  fi
}
off() { record "$1" BLOCKED "$2"; }
web() { (cd frontend && "$@"); }
echo "QA evidence: $log_dir"
gate source-diff git diff --check
gate backend-security env PYTHONPATH=backend python3 -m unittest discover -s backend/tests -p test_security_protocol.py -v
gate backend-primitives env PYTHONPATH=backend python3 -m unittest discover -s backend/tests -p test_release_primitives.py -v
gate backend-sms-mocked env PYTHONPATH=backend python3 -m unittest discover -s backend/tests -p test_sms_rest_offline.py -v
gate deploy-regression python3 scripts/test-deploy-server.py
gate redesign-baseline python3 scripts/test-redesign-static.py
gate action-presentation node frontend/scripts/action-presentation.test.mjs
gate stale-request-and-search node frontend/scripts/latest-request.test.mjs
gate browser-script-syntax node --check frontend/scripts/ui-interactions.cjs

if docker info > "$log_dir/docker-preflight.log" 2>&1; then
  gate isolated-release-qa bash scripts/run-release-qa.sh
else
  off isolated-release-qa "Docker inaccessible; see docker-preflight.log"
fi

if [[ -x frontend/node_modules/.bin/next && -x frontend/node_modules/.bin/tsc ]]; then
  if gate web-dependencies web npm ls --all; then
    gate web-typecheck web npm run typecheck
    gate web-production-build web npm run build
  else
    off web-typecheck "clean npm ci required"
    off web-production-build "clean npm ci required"
  fi
else
  # The Dockerfile runs npm ci from the unchanged lockfile. Only credit a stage
  # when its success marker is present in this run, even if later E2E fails.
  docker_log="$log_dir/isolated-release-qa.log"
  if [[ -f "$docker_log" ]] && grep -qx 'QA_STAGE_PASS: web-exact-lock-build' "$docker_log"; then
    record web-dependencies PASS "exact lock in isolated Docker build"
    record web-production-build PASS "exact build in isolated-release-qa.log"
  else
    off web-dependencies "local npm ci unavailable; exact Docker build not confirmed"
    off web-production-build "exact Docker build not confirmed"
  fi
  if [[ -f "$docker_log" ]] && grep -qx 'QA_STAGE_PASS: web-exact-lock-typecheck' "$docker_log"; then
    record web-typecheck PASS "exact typecheck in isolated-release-qa.log"
  else
    off web-typecheck "exact Docker typecheck not confirmed"
  fi
fi

# Separate web acceptance gates. Never infer them from a unit test.
printf 'Real provider delivery (with authorization), responsive web/accessibility and performance sign-off are separate acceptance gates.\n'
printf '\nAutomated gate summary: %s failure(s), %s blocked. Evidence: %s\n' "$failed" "$blocked" "$summary"
if ((failed || blocked)); then exit 1; fi
echo "AUTOMATED GATES PASS; not a release sign-off until separate acceptance gates pass."
