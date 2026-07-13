#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
git config core.hooksPath .githooks
chmod +x .githooks/prepare-commit-msg .githooks/commit-msg 2>/dev/null || true
echo "Git hooks installed (core.hooksPath=.githooks — strips Cursor attribution)"
