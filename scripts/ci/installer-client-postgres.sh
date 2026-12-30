#!/usr/bin/env bash
# Étape de workflow : met le client PostgreSQL de la version du serveur en tête du PATH des étapes
# suivantes. La version vient de `scripts/lib-client-postgres.sh`.
set -euo pipefail

# shellcheck source=scripts/lib-client-postgres.sh
source "$(dirname "$0")/../lib-client-postgres.sh"

: "${GITHUB_PATH:?variable requise (GitHub Actions)}"
BIN="${PG_RACINE:-/usr/lib/postgresql}/${PG_MAJEURE}/bin"

if [ ! -x "${BIN}/pg_restore" ] || [ ! -x "${BIN}/psql" ]; then
  sudo apt-get update
  sudo apt-get install -y "postgresql-client-${PG_MAJEURE}"
fi
if [ ! -x "${BIN}/pg_restore" ] || [ ! -x "${BIN}/psql" ]; then
  echo "❌ Client PostgreSQL ${PG_MAJEURE} introuvable dans ${BIN}" >&2
  exit 1
fi
echo "${BIN}" >>"${GITHUB_PATH}"
"${BIN}/pg_restore" --version
