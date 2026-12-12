#!/bin/zsh
set -eu
cd "$(dirname "$0")/.."
source_dir="$HOME/Documents/New project/stock-tracker"
[[ -r "$source_dir/.env" && -r "$source_dir/.env.local" ]] || { echo "Source configuration missing"; exit 1; }
export GOOGLE_CLOUD_PROJECT=takeaway-stock
export GOOGLE_CLOUD_QUOTA_PROJECT=takeaway-stock
unset DATABASE_URL DIRECT_URL
node --env-file="$source_dir/.env" --env-file="$source_dir/.env.local" scripts/migrate-stock.mjs "$@"
