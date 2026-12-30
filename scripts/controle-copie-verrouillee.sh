#!/usr/bin/env bash
# Contrôle nocturne de la seconde copie de la base (bucket verrouillé) : âge, puis restauration.
# Appelé par `.github/workflows/nightly.yml`, job `backup-drill`. Lecture seule sur R2.
#
#   - bucket illisible (droits, réseau) ............... échec : on ne sait pas ce qu'il contient
#   - aucune copie .................................... avertissement avant la date butoir, puis échec
#   - copie la plus récente de 26 h ou plus ........... échec
#   - sinon ........................................... restauration réelle, qui décide
#
# Date butoir : EXIGEE_DES_DEFAUT ci-dessous, modifiable par COPIE_VERROUILLEE_EXIGEE_DES
# (AAAA-MM-JJ, UTC). COPIE_VERROUILLEE_EXIGEE=true exige la copie sans attendre cette date.
# Chaque échec, et l'avertissement d'absence, envoie un message Telegram (best-effort).
#
# Variables : R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_ENDPOINT, plus celles de
# `restore-postgres-test-r2.sh` (BACKUP_ENCRYPTION_PASSPHRASE et, après une rotation,
# BACKUP_ENCRYPTION_PASSPHRASE_PRECEDENTE ; DATABASE_URL_TEST, TELEGRAM_*).

set -euo pipefail

# Même nom que BUCKET_VERROUILLE dans backup-postgres-r2.sh.
BUCKET_VERROUILLE="axion-ia-backups-base-immutable"
# Copie à 03:00 UTC, contrôle vers 06:00 : une seule nuit manquée donne environ 27 h.
AGE_MAX_H=26
EXIGEE_DES_DEFAUT="2027-01-02"
EXIGEE_DES="${COPIE_VERROUILLEE_EXIGEE_DES:-${EXIGEE_DES_DEFAUT}}"
SCRIPT_RESTAURATION="${SCRIPT_RESTAURATION:-$(dirname "$0")/restore-postgres-test-r2.sh}"

prevenir() {
  if [ -n "${TELEGRAM_BOT_TOKEN:-}" ] && [ -n "${TELEGRAM_CHAT_ID:-}" ]; then
    curl -fsS -m 10 -X POST \
      "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage" \
      -d "chat_id=${TELEGRAM_CHAT_ID}" \
      --data-urlencode "text=$1" >/dev/null 2>&1 || true
  fi
}

echec() {
  echo "::error::Seconde copie de la base : $1"
  prevenir "🔴 Seconde copie de la base : $1"
  exit "${2:-1}"
}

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
  echec "bucket illisible (code ${CODE}). Vérifier l'accès de la clé R2 à ${BUCKET_VERROUILLE}."
fi

if [ -z "${LISTE}" ]; then
  if ! [[ "${EXIGEE_DES}" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]] || ! date -u -d "${EXIGEE_DES}" +%s >/dev/null 2>&1; then
    echec "aucune copie, et date butoir illisible (COPIE_VERROUILLEE_EXIGEE_DES attend AAAA-MM-JJ)."
  fi
  AUJOURDHUI="$(date -u +%Y-%m-%d)"
  # Au format AAAA-MM-JJ, l'ordre du texte est celui des dates.
  if [ "${COPIE_VERROUILLEE_EXIGEE:-}" = "true" ] || ! [[ "${AUJOURDHUI}" < "${EXIGEE_DES}" ]]; then
    echec "aucune copie dans ${BUCKET_VERROUILLE}, alors qu'elle est exigée."
  fi
  ABSENCE="aucune copie dans ${BUCKET_VERROUILLE} pour l'instant. Rien n'a été contrôlé. Échec à partir du ${EXIGEE_DES}."
  echo "::warning::Seconde copie de la base : ${ABSENCE}"
  prevenir "🟠 Seconde copie de la base : ${ABSENCE}"
  exit 0
fi

# L'âge vient de la date UTC du nom (tri par nom = tri par date), comme la restauration.
DERNIERE="$(printf '%s\n' "${LISTE}" | awk '{print $4}' \
  | grep -E '^axion-ia-pg-daily-[0-9]{8}-[0-9]{6}-.*\.dump\.gz\.enc$' | sort | tail -1 || true)"
if [ -z "${DERNIERE}" ]; then
  echec "aucun fichier au nom attendu dans ${BUCKET_VERROUILLE}."
fi

T="${DERNIERE#axion-ia-pg-daily-}"
INSTANT="$(date -u -d "${T:0:4}-${T:4:2}-${T:6:2} ${T:9:2}:${T:11:2}:${T:13:2}" +%s 2>/dev/null)" \
  || echec "date illisible dans le nom de la copie la plus récente."
AGE_S=$(($(date -u +%s) - INSTANT))
AGE_H=$((AGE_S / 3600))
if [ "${AGE_S}" -ge $((AGE_MAX_H * 3600)) ]; then
  echec "la plus récente a ${AGE_H} h (maximum ${AGE_MAX_H} h)."
fi
echo "→ Copie la plus récente : ${AGE_H} h. Restauration…"

CODE=0
R2_BUCKET_NAME="${BUCKET_VERROUILLE}" NOM_COPIE="Copie verrouillée" bash "${SCRIPT_RESTAURATION}" || CODE=$?
if [ "${CODE}" -ne 0 ]; then
  echec "restauration d'essai en échec (code ${CODE}), copie de ${AGE_H} h." "${CODE}"
fi
