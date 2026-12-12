#!/usr/bin/env bash
# Usage: scripts/restore.sh <dump-file> <target-database-url>
# Replaces every object in the target database with the dump's contents. Stop the API first.
set -euo pipefail
dump="${1:?dump file}"; target="${2:?target database URL (given explicitly, never taken from the environment)}"
target="${target%%\?*}"
pg_restore --clean --if-exists --no-owner --no-privileges --exit-on-error --single-transaction --dbname="$target" "$dump"
echo "restored $dump into ${target##*/}"
