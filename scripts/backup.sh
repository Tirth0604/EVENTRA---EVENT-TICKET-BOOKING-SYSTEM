#!/usr/bin/env bash
# Usage: DATABASE_URL=postgresql://... scripts/backup.sh [output-file]
# Writes a compressed, restorable custom-format dump. Store it off the database host, encrypted.
set -euo pipefail
url="${DATABASE_URL:?set DATABASE_URL}"
url="${url%%\?*}" # pg_dump rejects Prisma's ?schema= parameter
out="${1:-eventra-$(date -u +%Y%m%dT%H%M%SZ).dump}"
pg_dump --format=custom --no-owner --no-privileges --file="$out" "$url"
pg_restore --list "$out" >/dev/null # fails if the dump is unreadable
echo "backup written: $out ($(wc -c <"$out") bytes)"
