#!/usr/bin/env bash
# Backup Postgres chiffré → Cloudflare R2 (off-site, S3-compatible).
#
# Stratégie complémentaire des Hetzner Backups Auto natifs :
# - Hetzner Backups = recovery rapide whole-VPS (~10 min restore)
# - R2 backup    = redondance off-site (cas où Hetzner a un major incident)
#
# Pipeline :
#   1. pg_dump --format=custom (fichier .dump compact, restorable via pg_restore)
#   2. gzip --best (compression supplémentaire ~3-5x)
#   3. openssl enc -aes-256-cbc -salt -pbkdf2 -pass env:BACKUP_ENCRYPTION_PASSPHRASE
#   4. aws s3 cp ... s3://$R2_BUCKET/postgres/{type}/{filename} via R2 endpoint
#   5. rm fichier local (zero local storage retained)
#   6. liste & supprime backups au-delà de la rétention par type
#   7. daily seulement : seconde copie du même fichier vers le bucket verrouillé
#      (verrou 35 jours, expiration 36 jours, réglés côté Cloudflare). Best-effort.
#
# Variables requises :
#   DATABASE_URL                  Postgres URL (pg_dump source)
#   BACKUP_ENCRYPTION_PASSPHRASE  AES-256 (32+ chars random)
#   R2_ACCOUNT_ID                 Cloudflare account ID
#   R2_ACCESS_KEY_ID              R2 token Access Key
#   R2_SECRET_ACCESS_KEY          R2 token Secret Key
#   R2_BUCKET_NAME                bucket (ex: axion-ia-backups)
#   R2_ENDPOINT                   https://<account>.r2.cloudflarestorage.com
#   TELEGRAM_BOT_TOKEN            (optionnel) bot pour alertes
#   TELEGRAM_CHAT_ID              (optionnel) chat ID alertes
#
# Usage :
#   bash scripts/backup-postgres-r2.sh                   # daily auto
#   bash scripts/backup-postgres-r2.sh --type weekly
#   bash scripts/backup-postgres-r2.sh --type monthly
#   bash scripts/backup-postgres-r2.sh --restore <key>   # download + decrypt to /tmp
#
# Dépendances runtime (alpine-friendly) :
#   pg_dump, openssl, gzip, aws-cli (ou rclone si préféré)
#
# Cron sur VPS Hetzner (via Coolify Terminal `crontab -e`) :
#   0 3 * * *  bash /opt/axion-ia/scripts/backup-postgres-r2.sh
#   0 4 * * 0  bash /opt/axion-ia/scripts/backup-postgres-r2.sh --type weekly
#   0 5 1 * *  bash /opt/axion-ia/scripts/backup-postgres-r2.sh --type monthly

set -euo pipefail

# ─── Lib commune (ADR 0032) : ajoute healthcheck_ping + report_backup_run. ────
# Sourcée en tête → les helpers locaux définis plus bas restent prioritaires.
COMPONENT="postgres"
COMPONENT_LABEL="POSTGRES-R2"
# Chemin reçu du lanceur (dossier de l'hôte) : écrit en dur ici, le compteur mourait avec le conteneur
# et l'alerte, qui attendait deux échecs de suite, ne partait jamais.
FAIL_COUNT_FILE="${FAIL_COUNT_FILE:-/var/log/backup-fails-r2-count.log}"
# shellcheck source=scripts/backup-lib.sh
source "$(dirname "$0")/backup-lib.sh" 2>/dev/null || true

# ─── Configuration ───────────────────────────────────────────────────────────

BACKUP_TYPE="${BACKUP_TYPE:-daily}"
case "${1:-}" in
  --type) BACKUP_TYPE="${2:-daily}" ;;
  --restore) RESTORE_KEY="${2:?--restore needs an object key}" ;;
  daily|weekly|monthly) BACKUP_TYPE="$1" ;;
esac

DATE_TAG="$(date -u +%Y%m%d-%H%M%S)"
HOSTNAME_TAG="$(hostname -s 2>/dev/null || echo unknown)"
WORK_DIR="$(mktemp -d -t axion-ia-backup-XXXXXX)"
trap a_la_sortie EXIT

# Autonome (n'appelle que des fonctions anciennes de la bibliothèque) : les deux fichiers sont
# téléchargés séparément et peuvent être de versions différentes juste après une fusion.
ETAPE="preparation"
RAISON_ECHEC=""
a_la_sortie() {
  local code=$?
  trap - EXIT
  rm -rf "${WORK_DIR}"
  if [ "${code}" -ne 0 ] && [ -z "${RESTORE_KEY:-}" ]; then
    [ -n "${RAISON_ECHEC}" ] || record_fail "${ETAPE}"
    report_backup_run "failed" "null" "null" "r2" "" "${RAISON_ECHEC}" 2>/dev/null || true
    healthcheck_ping "/fail" 2>/dev/null || true
    echo "❌ Backup ${BACKUP_TYPE} en échec (${RAISON_ECHEC})"
  fi
}

BACKUP_NAME="axion-ia-pg-${BACKUP_TYPE}-${DATE_TAG}-${HOSTNAME_TAG}.dump.gz.enc"
LOCAL_PATH="${WORK_DIR}/${BACKUP_NAME}"
REMOTE_KEY="postgres/${BACKUP_TYPE}/${BACKUP_NAME}"

case "${BACKUP_TYPE}" in
  daily)   RETENTION_COUNT=7  ;;
  weekly)  RETENTION_COUNT=4  ;;
  monthly) RETENTION_COUNT=12 ;;
  *) echo "❌ Type inconnu : ${BACKUP_TYPE} (daily|weekly|monthly)"; exit 1 ;;
esac

# ─── Helpers ─────────────────────────────────────────────────────────────────

require_var() {
  local name="$1"
  if [ -z "${!name:-}" ]; then
    echo "❌ Variable requise manquante : ${name}"
    record_fail "missing_var:${name}"
    exit 1
  fi
}

# ─── Anti-spam fail consécutifs (cf. audit D5+D6 P1-9) ──────────────────────
FAIL_COUNT_FILE="${FAIL_COUNT_FILE:-/var/log/backup-fails-r2-count.log}"

record_fail() {
  local reason="$1"
  mkdir -p "$(dirname "${FAIL_COUNT_FILE}")" 2>/dev/null || true
  local count=$(cat "${FAIL_COUNT_FILE}" 2>/dev/null || echo 0)
  count=$((count + 1))
  echo "${count}" > "${FAIL_COUNT_FILE}" || true
  # Lus par `report_backup_run` et `a_la_sortie`.
  CONSECUTIVE_FAILURES="${count}"
  RAISON_ECHEC="${reason}"
  if [ "${count}" -ge 2 ]; then
    notify_telegram "🔴🔴 [BACKUP-R2] CASCADING FAIL — ${count} backups R2 consécutifs échoués (raison : ${reason})"
  else
    notify_telegram "🔴 [BACKUP-R2] Backup ${BACKUP_TYPE} en échec (raison : ${reason})"
  fi
}

record_success() {
  if [ -f "${FAIL_COUNT_FILE}" ]; then
    local count=$(cat "${FAIL_COUNT_FILE}" 2>/dev/null || echo 0)
    if [ "${count}" -ge 1 ]; then
      notify_telegram "🟢 [BACKUP-R2] Recovery OK après ${count} échecs consécutifs"
    fi
    rm -f "${FAIL_COUNT_FILE}"
  fi
}

# Sans mise en forme : un « _ » isolé dans une raison ferait refuser le message entier par Telegram.
notify_telegram() {
  local msg="$1"
  if [ -n "${TELEGRAM_BOT_TOKEN:-}" ] && [ -n "${TELEGRAM_CHAT_ID:-}" ]; then
    curl -fsSL -m 10 -X POST \
      "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage" \
      -d "chat_id=${TELEGRAM_CHAT_ID}" \
      -d "text=${msg}" >/dev/null 2>&1 || true
  fi
}

s3() {
  # Wrapper aws-cli avec endpoint R2 + region auto. Utilise les standard
  # AWS env vars pour les creds (AWS_ACCESS_KEY_ID/SECRET) qu'on map depuis R2_*.
  # AWS_PAGER="" désactive le pager (équivalent --cli-pager= en v2 mais
  # compatible aws-cli v1 du repo Alpine, qui ne reconnaît pas le flag).
  AWS_ACCESS_KEY_ID="${R2_ACCESS_KEY_ID}" \
    AWS_SECRET_ACCESS_KEY="${R2_SECRET_ACCESS_KEY}" \
    AWS_REGION="auto" \
    AWS_PAGER="" \
    aws --endpoint-url "${R2_ENDPOINT}" "$@"
}

# ─── Seconde copie, bucket verrouillé ────────────────────────────────────────
# Verrou de 35 jours et expiration à 36 jours sont des réglages du bucket : ce script
# n'y fait QUE des ajouts, jamais de suppression ni de rotation. Contrôlée chaque nuit par
# `scripts/controle-copie-verrouillee.sh` (nightly.yml), qui porte l'alerte.
BUCKET_VERROUILLE="axion-ia-backups-base-immutable"
# Durée totale maximale, reprises comprises (`timeout` coupe tout au-delà).
COPIE_VERROUILLEE_DELAI_S="${COPIE_VERROUILLEE_DELAI_S:-600}"

seconde_copie_verrouillee() {
  # Pas le wrapper s3() : `timeout` ne sait lancer qu'un programme, pas une fonction.
  AWS_ACCESS_KEY_ID="${R2_ACCESS_KEY_ID}" \
    AWS_SECRET_ACCESS_KEY="${R2_SECRET_ACCESS_KEY}" \
    AWS_REGION="auto" \
    AWS_PAGER="" \
    timeout -k 10 "${COPIE_VERROUILLEE_DELAI_S}" \
    aws --endpoint-url "${R2_ENDPOINT}" --cli-connect-timeout 10 --cli-read-timeout 60 \
    s3 cp "${LOCAL_PATH}" "s3://${BUCKET_VERROUILLE}/${REMOTE_KEY}" \
    --metadata "type=${BACKUP_TYPE},date=${DATE_TAG},host=${HOSTNAME_TAG}"
}

# ─── Mode restore ────────────────────────────────────────────────────────────

if [ -n "${RESTORE_KEY:-}" ]; then
  require_var DATABASE_URL
  require_var BACKUP_ENCRYPTION_PASSPHRASE
  require_var R2_ACCESS_KEY_ID
  require_var R2_SECRET_ACCESS_KEY
  require_var R2_BUCKET_NAME
  require_var R2_ENDPOINT

  PG_URL_CLEAN="${DIRECT_URL%%\?*}"
  [ -z "$PG_URL_CLEAN" ] && PG_URL_CLEAN="${DATABASE_URL%%\?*}"

  echo "→ Mode restore depuis : s3://${R2_BUCKET_NAME}/${RESTORE_KEY}"
  s3 s3 cp "s3://${R2_BUCKET_NAME}/${RESTORE_KEY}" "${WORK_DIR}/restore.enc"
  echo "→ Decrypt + decompress"
  # Phrase précédente (rotation) : seulement si la bibliothèque est à côté du script.
  PHRASE_SAUVEGARDE_VAR=BACKUP_ENCRYPTION_PASSPHRASE
  if [ -f "$(dirname "$0")/lib-dechiffrer-sauvegarde.sh" ]; then
    # shellcheck source=scripts/lib-dechiffrer-sauvegarde.sh
    source "$(dirname "$0")/lib-dechiffrer-sauvegarde.sh"
    choisir_phrase_sauvegarde "${WORK_DIR}/restore.enc"
  elif [ -n "${BACKUP_ENCRYPTION_PASSPHRASE_PRECEDENTE:-}" ]; then
    echo "⚠️ lib-dechiffrer-sauvegarde.sh absente à côté du script : la phrase précédente ne sera pas essayée" >&2
  fi
  openssl enc -d -aes-256-cbc -pbkdf2 -salt \
    -pass "env:${PHRASE_SAUVEGARDE_VAR}" \
    -in "${WORK_DIR}/restore.enc" -out "${WORK_DIR}/restore.dump.gz"
  gunzip "${WORK_DIR}/restore.dump.gz"
  echo "→ Test pg_restore --list (validates dump integrity, no DB write)"
  pg_restore --list "${WORK_DIR}/restore.dump" | head -20
  echo
  echo "✅ Dump valide. Pour restorer pour de vrai dans la DB cible :"
  echo "   pg_restore --clean --if-exists --no-owner --dbname=\"${PG_URL_CLEAN}\" ${WORK_DIR}/restore.dump"
  exit 0
fi

# ─── Mode backup ─────────────────────────────────────────────────────────────

require_var DATABASE_URL
require_var BACKUP_ENCRYPTION_PASSPHRASE
require_var R2_ACCESS_KEY_ID
require_var R2_SECRET_ACCESS_KEY
require_var R2_BUCKET_NAME
require_var R2_ENDPOINT

# pg_dump n'accepte pas les params Prisma (?schema=, ?connection_limit=,
# ?pool_timeout=). On utilise DIRECT_URL si dispo (déjà sans pool params),
# sinon on strip les params problématiques de DATABASE_URL.
PG_URL="${DIRECT_URL:-$DATABASE_URL}"
# Strip tous les query params (le seul param utile pour pg_dump serait
# sslmode= ou similar que Prisma met aussi mais c'est rare en interne docker)
PG_URL_CLEAN="${PG_URL%%\?*}"

echo "→ Backup ${BACKUP_TYPE} : ${BACKUP_NAME}"
echo "→ pg_dump → gzip → encrypt"
ETAPE="export"
pg_dump --format=custom --no-owner --no-acl "${PG_URL_CLEAN}" \
  | gzip --best \
  | openssl enc -aes-256-cbc -salt -pbkdf2 \
      -pass "env:BACKUP_ENCRYPTION_PASSPHRASE" \
      -out "${LOCAL_PATH}"

SIZE_HUMAN=$(du -h "${LOCAL_PATH}" | cut -f1)
SIZE_BYTES=$(stat -c%s "${LOCAL_PATH}" 2>/dev/null || echo null)
echo "→ Taille chiffrée : ${SIZE_HUMAN}"

echo "→ Upload R2 : ${REMOTE_KEY}"
ETAPE="envoi"
s3 s3 cp "${LOCAL_PATH}" "s3://${R2_BUCKET_NAME}/${REMOTE_KEY}" \
  --metadata "type=${BACKUP_TYPE},date=${DATE_TAG},host=${HOSTNAME_TAG}"

# ─── Rétention ───────────────────────────────────────────────────────────────

echo "→ Pruning (rétention ${RETENTION_COUNT} ${BACKUP_TYPE})"
ETAPE="rotation"
# La copie est déjà envoyée : une rotation impossible se signale, elle n'annule rien.
STATUT="success" RAISON="" SIGNE="✅" RESERVE=""
if ! ALL=$(s3 s3 ls "s3://${R2_BUCKET_NAME}/postgres/${BACKUP_TYPE}/" | awk '{print $4}' | sort -r); then
  ALL=""
  STATUT="warning" RAISON="rotation_non_faite" SIGNE="⚠️" RESERVE=" (anciennes copies non supprimées)"
fi
COUNT=0
while IFS= read -r KEY; do
  [ -z "${KEY}" ] && continue
  COUNT=$((COUNT + 1))
  if [ "${COUNT}" -gt "${RETENTION_COUNT}" ]; then
    echo "  delete: postgres/${BACKUP_TYPE}/${KEY}"
    s3 s3 rm "s3://${R2_BUCKET_NAME}/postgres/${BACKUP_TYPE}/${KEY}" || true
  fi
done <<< "${ALL}"

record_success
report_backup_run "${STATUT}" "${SIZE_BYTES}" "null" "r2" "${REMOTE_KEY}" "${RAISON}" 2>/dev/null || true
healthcheck_ping 2>/dev/null || true
echo "${SIGNE} Backup OK : ${REMOTE_KEY} (${SIZE_HUMAN})${RESERVE}"
notify_telegram "${SIGNE} Backup ${BACKUP_TYPE} OK · ${SIZE_HUMAN} · ${BACKUP_NAME}${RESERVE}"

# ─── Seconde copie (daily) ───────────────────────────────────────────────────
# En tout dernier : la première copie, sa rotation et son compte rendu sont déjà faits. Un échec
# ou une coupure ici ne change donc rien pour elle, ni le code de sortie.
if [ "${BACKUP_TYPE}" = "daily" ]; then
  echo "→ Seconde copie (bucket verrouillé) : ${REMOTE_KEY}"
  if seconde_copie_verrouillee; then
    echo "✅ Seconde copie OK"
  else
    echo "⚠️ Seconde copie (bucket verrouillé) non faite ; la première copie reste valable."
    notify_telegram "⚠️ Seconde copie verrouillée non faite · la première copie est OK"
  fi
fi
exit 0
