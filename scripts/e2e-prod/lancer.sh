#!/usr/bin/env bash
# Lance les essais Playwright CONTRE LA PRODUCTION (pages collaborateurs, 10/12/2026), depuis le poste du pilote.
# Jamais dans la CI (la config le refuse). Lecture seule par défaut.
#
#   bash scripts/e2e-prod/lancer.sh                 # tous les personas, lecture seule
#   bash scripts/e2e-prod/lancer.sh 07 09           # seulement les fichiers 07-… et 09-…
#   E2E_PROD_ECRITURE=1 bash scripts/e2e-prod/lancer.sh 01   # écrit sur le dossier d'essai n° 1
#   bash scripts/e2e-prod/lancer.sh session-admin   # ouvre Chrome : se connecter (2FA), puis fermer
#
# Variables : voir axion-plans-prive pages-collaborateurs/verifs/PLAN-TESTS-REELS-2026-12-10.md § D.
# Les valeurs peuvent être mises dans un fichier .env.e2e-prod (jamais commité : couvert par .env*).
set -euo pipefail
cd "$(dirname "$0")/../.."

if [ -f .env.e2e-prod ]; then
  set -a
  # shellcheck disable=SC1091
  . ./.env.e2e-prod
  set +a
fi
export BASE_URL="${BASE_URL:-https://axion-ia.com}"

if [ "${1:-}" = "session-admin" ]; then
  : "${ADMIN_URL_PREFIX:?ADMIN_URL_PREFIX requis}"
  fichier="${E2E_PROD_ADMIN_SESSION:-test-results-prod/session-admin.json}"
  mkdir -p "$(dirname "$fichier")"
  echo "Connectez-vous dans la fenêtre (mot de passe + 2FA), puis fermez-la. Session -> $fichier"
  exec pnpm exec playwright open --save-storage="$fichier" "$BASE_URL/fr/$ADMIN_URL_PREFIX"
fi

echo "Cible : $BASE_URL — écriture : ${E2E_PROD_ECRITURE:-0} (1 = écrit sur les dossiers d'essai seulement)"
filtres=()
for n in "$@"; do filtres+=("tests/e2e-prod/${n}-"); done
mkdir -p test-results-prod/captures
exec pnpm exec playwright test -c playwright.prod.config.ts "${filtres[@]}"
