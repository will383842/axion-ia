#!/bin/sh
# Rejoue les essais : sh tests/e2e/console-campagnes/lancer.sh [arguments playwright]
: "${CAPTURES_DIR:=/tmp/campagnes-captures}"
exec env -i HOME="$HOME" PATH="$PATH" LANG=C.UTF-8 \
  CAMPAGNES_BAC_A_SABLE=1 CAPTURES_DIR="$CAPTURES_DIR" \
  DATABASE_URL="${BAC_DATABASE_URL:-postgresql://axion:axion@127.0.0.1:5432/axion_e2e_campagnes}" \
  DIRECT_URL="${BAC_DATABASE_URL:-postgresql://axion:axion@127.0.0.1:5432/axion_e2e_campagnes}" \
  REDIS_URL="${BAC_REDIS_URL:-redis://127.0.0.1:6379}" \
  E2E_BASE_URL="${E2E_BASE_URL:-http://localhost:3000}" \
  AUTH_SECRET=local-essai-secret-32-caracteres-minimum-xx \
  PII_ENCRYPTION_KEY=local-essai-pii-key-32-caracteres-xxxxxxxx \
  npx playwright test -c tests/e2e/console-campagnes/playwright.config.ts "$@"
