#!/usr/bin/env bash
# Contrôle nocturne de la seconde copie de la base (bucket verrouillé) : âge, puis restauration.
# Appelé par `.github/workflows/nightly.yml`, job `backup-drill`. Lecture seule sur R2.
#
#   - bucket illisible (droits, réseau) ............... échec : on ne sait pas ce qu'il contient
#   - aucune copie .................................... avertissement, sauf si
#                                                       COPIE_VERROUILLEE_EXIGEE=true : échec
#   - copie la plus récente de plus de 30 h ........... échec
#   - sinon ........................................... restauration réelle, qui décide
#
# Variables : R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_ENDPOINT, plus celles de
# `restore-postgres-test-r2.sh` (BACKUP_ENCRYPTION_PASSPHRASE, DATABASE_URL_TEST, TELEGRAM_*).

set -euo pipefail

# Même nom que BUCKET_VERROUILLE dans backup-postgres-r2.sh.
BUCKET_VERROUILLE="axion-ia-backups-base-immutable"
AGE_MAX_H=30
SCRIPT_RESTAURATION="${SCRIPT_RESTAURATION:-$(dirname "$0")/restore-postgres-test-r2.sh}"

: "${R2_ACCESS_KEY_ID:?variable requise}" "${R2_SECRET_ACCESS_KEY:?variable requise}" "${R2_ENDPOINT:?variable requise}"

ERREURS="$(mktemp)"
trap 'rm -f "${ERREURS}"' EXIT

CODE=0
LISTE="$(AWS_ACCESS_KEY_ID="${R2_ACCESS_KEY_ID}" \
  AWS_SECRET_ACCESS_KEY="${R2_SECRET_ACCESS_KEY}" \
  AWS_REGION="auto" AWS_PAGER="" \
  aws --endpoint-url "${R2_ENDPOINT}" s3 ls "s3://${BUCKET_VERROUILLE}/postgres/daily/" \
  2>"${ERREURS}")" || CODE=$?

# `aws s3 ls` rend 1 sans rien écrire sur un préfixe vide ; une vraie erreur écrit sur stderr.
if [ "${CODE}" -ne 0 ] && { [ "${CODE}" -ne 1 ] || [ -s "${ERREURS}" ]; }; then
  echo "::error::Seconde copie de la base : bucket illisible (code ${CODE}). Vérifier l'accès de la clé R2 à ${BUCKET_VERROUILLE}."
  exit 1
fi

if [ -z "${LISTE}" ]; then
  if [ "${COPIE_VERROUILLEE_EXIGEE:-}" = "true" ]; then
    echo "::error::Seconde copie de la base : aucune copie dans ${BUCKET_VERROUILLE}, alors qu'elle est exigée."
    exit 1
  fi
  echo "::warning::Seconde copie de la base : aucune copie dans ${BUCKET_VERROUILLE} pour l'instant. Rien n'a été contrôlé."
  exit 0
fi

# L'âge vient de la date UTC du nom (tri par nom = tri par date), comme la restauration.
DERNIERE="$(printf '%s\n' "${LISTE}" | awk '{print $4}' \
  | grep -E '^axion-ia-pg-daily-[0-9]{8}-[0-9]{6}-.*\.dump\.gz\.enc$' | sort | tail -1 || true)"
if [ -z "${DERNIERE}" ]; then
  echo "::error::Seconde copie de la base : aucun fichier au nom attendu dans ${BUCKET_VERROUILLE}."
  exit 1
fi

T="${DERNIERE#axion-ia-pg-daily-}"
INSTANT="$(date -u -d "${T:0:4}-${T:4:2}-${T:6:2} ${T:9:2}:${T:11:2}:${T:13:2}" +%s)"
AGE_S=$(($(date -u +%s) - INSTANT))
AGE_H=$((AGE_S / 3600))
if [ "${AGE_S}" -ge $((AGE_MAX_H * 3600)) ]; then
  echo "::error::Seconde copie de la base : la plus récente a ${AGE_H} h (maximum ${AGE_MAX_H} h)."
  exit 1
fi
echo "→ Copie la plus récente : ${AGE_H} h. Restauration…"

R2_BUCKET_NAME="${BUCKET_VERROUILLE}" NOM_COPIE="Copie verrouillée" bash "${SCRIPT_RESTAURATION}"
