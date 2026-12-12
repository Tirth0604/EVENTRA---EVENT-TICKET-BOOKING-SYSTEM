#!/usr/bin/env bash
# Proves each backend/prisma/rollbacks/<migration>.down.sql really undoes its migration:
#   A = all migrations, then the down scripts from the newest back to <migration>
#   B = only the migrations before <migration>
# The schemas of A and B must be identical, and re-applying the ups on A must succeed.
# Uses throwaway databases; needs psql on PATH (or PGBIN) and a superuser URL.
set -euo pipefail
cd "$(dirname "$0")/../backend"
ADMIN_URL=${ADMIN_URL:-postgresql://postgres@localhost:5432}
[ -n "${PGBIN:-}" ] && export PATH="$PGBIN:$PATH"
run() { psql "$1" -q -v ON_ERROR_STOP=1 >/dev/null < "$2"; } # stdin: psql.exe cannot open paths past MAX_PATH
sql() { psql "$ADMIN_URL/postgres" -q -v ON_ERROR_STOP=1 -c "$1" >/dev/null 2>&1; }
fresh() { sql "DROP DATABASE IF EXISTS $1"; sql "CREATE DATABASE $1"; }

migrations=$(ls -d prisma/migrations/*/ | xargs -n1 basename | sort)
rollbacks=$(ls prisma/rollbacks/*.down.sql | xargs -n1 basename | sed 's/\.down\.sql$//' | sort -r)

for target in $rollbacks; do
  a="rollback_a_$$"; b="rollback_b_$$"
  fresh "$a"; fresh "$b"
  for m in $migrations; do run "$ADMIN_URL/$a" "prisma/migrations/$m/migration.sql"; done
  for r in $rollbacks; do
    run "$ADMIN_URL/$a" "prisma/rollbacks/$r.down.sql"
    [ "$r" = "$target" ] && break
  done
  for m in $migrations; do [[ "$m" < "$target" ]] && run "$ADMIN_URL/$b" "prisma/migrations/$m/migration.sql"; done
  # pg_dump also covers CHECK constraints and enum types, which prisma migrate diff ignores.
  schema() { pg_dump --schema-only --no-owner --no-privileges "$ADMIN_URL/$1" | grep -v -e '^--' -e '^$' -e '^\\restrict' -e '^\\unrestrict'; } # restrict keys are random per dump
  if diff <(schema "$a") <(schema "$b") >/tmp/rollback-diff.txt; then
    result="schema matches (pg_dump)"
  else
    echo "FAIL $target: schema after rollback differs from the schema before it:"; cat /tmp/rollback-diff.txt
    sql "DROP DATABASE $a"; sql "DROP DATABASE $b"; exit 1
  fi
  for m in $migrations; do [[ ! "$m" < "$target" ]] && run "$ADMIN_URL/$a" "prisma/migrations/$m/migration.sql"; done
  echo "ok   $target: $result, re-applying the migration works"
  sql "DROP DATABASE $a"; sql "DROP DATABASE $b"
done
