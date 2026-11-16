#!/usr/bin/env bash
set -euo pipefail

# Keep the original entry point working; the server installer owns production setup.
project_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
exec bash "$project_dir/deploy-server.sh" "$@"
