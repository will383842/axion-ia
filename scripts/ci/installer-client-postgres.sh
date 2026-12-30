#!/usr/bin/env bash
# Étape de workflow : met le client PostgreSQL de la version du serveur, déjà présent sur la machine,
# en tête du PATH des étapes suivantes. Rien n'est téléchargé ni installé : la machine `ubuntu-24.04`
# fournit la version 16. La version vient de `scripts/lib-client-postgres.sh`.
set -euo pipefail

# shellcheck source=scripts/lib-client-postgres.sh
source "$(dirname "$0")/../lib-client-postgres.sh"

: "${GITHUB_PATH:?variable requise (GitHub Actions)}"
BIN="${PG_RACINE:-/usr/lib/postgresql}/${PG_MAJEURE}/bin"

if [ ! -x "${BIN}/pg_restore" ] || [ ! -x "${BIN}/psql" ]; then
  echo "❌ L'image de la machine ne fournit plus le client ${PG_MAJEURE} (cherché dans ${BIN}) : voir docs/runbooks/R22-pg-restore-drill.md" >&2
  exit 1
fi
echo "${BIN}" >>"${GITHUB_PATH}"
"${BIN}/pg_restore" --version
