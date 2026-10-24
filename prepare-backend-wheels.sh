#!/usr/bin/env bash
set -euo pipefail

project_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
requirements="$project_dir/backend/requirements.txt"
wheelhouse="$project_dir/backend/wheelhouse"

if ! command -v python3 >/dev/null 2>&1 || ! python3 -m pip --version >/dev/null 2>&1; then
  cat >&2 <<'EOF'
برای آماده‌سازی وابستگی‌های بک‌اند، pip پایتون روی میزبان لازم است.
روی Ubuntu اجرا کن:
  apt-get update && apt-get install -y python3-pip
سپس دوباره ./start.sh را اجرا کن.
EOF
  exit 1
fi

case "$(dpkg --print-architecture)" in
  amd64)
    platforms=(manylinux_2_28_x86_64 manylinux2014_x86_64)
    ;;
  arm64)
    platforms=(manylinux_2_28_aarch64 manylinux2014_aarch64)
    ;;
  i386)
    platforms=(manylinux_2_28_i686 manylinux2014_i686)
    ;;
  *)
    echo "معماری میزبان برای ساخت wheel پایتون پشتیبانی نشده است: $(dpkg --print-architecture)" >&2
    exit 1
    ;;
esac

requirements_hash="$(sha256sum "$requirements" "${BASH_SOURCE[0]}" | sha256sum | cut -d ' ' -f 1)"
if [[ -f "$wheelhouse/.requirements.sha256" ]] && \
   [[ "$(cat "$wheelhouse/.requirements.sha256")" == "$requirements_hash" ]] && \
   find "$wheelhouse" -maxdepth 1 -name '*.whl' -print -quit | grep -q .; then
  echo "وابستگی‌های Python از قبل برای این requirements آماده هستند."
  exit 0
fi

tmp_wheelhouse="$(mktemp -d "$project_dir/backend/.wheelhouse.XXXXXX")"
trap 'rm -rf "$tmp_wheelhouse"' EXIT
platform_args=()
for platform in "${platforms[@]}"; do
  platform_args+=(--platform "$platform")
done

echo "در حال دریافت wheelهای Python از شبکه‌ی میزبان..."
# http-ece currently ships an sdist on PyPI, so build its universal wheel on the host first.
python3 -m pip wheel \
  --disable-pip-version-check \
  --no-deps \
  --wheel-dir "$tmp_wheelhouse" \
  'http-ece>=1.1.0'

python3 -m pip download \
  --disable-pip-version-check \
  --only-binary=:all: \
  --python-version 3.12 \
  --implementation cp \
  --abi cp312 \
  "${platform_args[@]}" \
  --find-links "$tmp_wheelhouse" \
  --dest "$tmp_wheelhouse" \
  -r "$requirements"
printf '%s\n' "$requirements_hash" > "$tmp_wheelhouse/.requirements.sha256"

rm -rf "$wheelhouse"
mv "$tmp_wheelhouse" "$wheelhouse"
trap - EXIT
echo "wheelهای بک‌اند آماده شدند: backend/wheelhouse"
