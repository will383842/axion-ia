#!/usr/bin/env bash
# Backup Postgres chiffré AES-256 → Hetzner Storage Box (Sprint 23 / M11).
#
# Doctrine §15 : "Test mensuel obligatoire restauration".
# Rétention : 7 quotidiens + 4 hebdomadaires + 12 mensuels.
#
# Variables requises :
#   - DATABASE_URL                  → Postgres source
#   - BACKUP_ENCRYPTION_PASSPHRASE  → AES-256 passphrase (32+ chars random)
#   - HETZNER_STORAGE_USER          → user@user.your-storagebox.de
#   - HETZNER_STORAGE_HOST          → user.your-storagebox.de
#   - TELEGRAM_BOT_TOKEN            → bot Telegram (alerts)
#   - TELEGRAM_CHAT_ID              → chat ID alerts ops
#
# Usage :
#   bash scripts/backup-postgres.sh                          (daily auto)
#   bash scripts/backup-postgres.sh --type weekly
#   bash scripts/backup-postgres.sh --type monthly
#   bash scripts/backup-postgres.sh --restore <filename>
#     ⚠️ ÉCRIT dans la base désignée par DATABASE_URL (pour un essai : une base jetable et vide).
#     Aucun autre argument n'est accepté après <filename>. Le type est lu dans le nom du fichier.
#
# Cron (sur VPS Hetzner CPX32, via Coolify ou crontab) :
#   0 3 * * *  bash /var/www/axion-ia/axionia/scripts/backup-postgres.sh
#   0 4 * * 0  bash /var/www/axion-ia/axionia/scripts/backup-postgres.sh --type weekly
#   0 5 1 * *  bash /var/www/axion-ia/axionia/scripts/backup-postgres.sh --type monthly

set -euo pipefail

# ─── Lib commune (ADR 0032) : ajoute healthcheck_ping + report_backup_run. ────
# Sourcée en tête → les helpers locaux définis plus bas (notify_telegram,
# record_fail/success) restent prioritaires (zéro changement de comportement).
COMPONENT="postgres"
COMPONENT_LABEL="POSTGRES-SB"
FAIL_COUNT_FILE="/var/log/backup-fails-count.log"   # préserve le chemin historique
# shellcheck source=scripts/backup-lib.sh
source "$(dirname "$0")/backup-lib.sh" 2>/dev/null || true

# ─── Configuration ───────────────────────────────────────────────────────────

BACKUP_DIR="${BACKUP_DIR:-/tmp/axion-ia-backups}"
BACKUP_TYPE="${1:-daily}"
[[ "${1:-}" == "--type" ]] && BACKUP_TYPE="${2:-daily}"

# Restauration : la cible est DATABASE_URL, rien d'autre. Un argument en trop (ex. `--target-db`) serait
# ignoré et la restauration écrirait ailleurs que prévu : on refuse.
RESTORE_FILE=""
if [[ "${1:-}" == "--restore" ]]; then
  RESTORE_FILE="${2:?--restore <filename>}"
  if [ "$#" -gt 2 ]; then
    echo "❌ Argument en trop après --restore <filename> : la base cible se choisit avec DATABASE_URL"
    exit 1
  fi
  # Seul un nom produit par ce script est accepté (ni chemin, ni `;`), avant tout appel.
  # Le type (dossier sur la Storage Box) se lit dans ce nom : axion-ia-pg-<type>-<date>-<heure>-<hôte>.
  MOTIF_NOM='^axion-ia-pg-(daily|weekly|monthly)-[0-9]{8}-[0-9]{6}-[A-Za-z0-9._-]+\.sql\.gz\.enc$'
  if [[ ! "${RESTORE_FILE}" =~ ${MOTIF_NOM} ]]; then
    echo "❌ Nom de sauvegarde refusé : attendu axion-ia-pg-<daily|weekly|monthly>-<AAAAMMJJ>-<HHMMSS>-<hôte>.sql.gz.enc"
    exit 1
  fi
  BACKUP_TYPE="${BASH_REMATCH[1]}"
fi

DATE_TAG="$(date -u +%Y%m%d-%H%M%S)"
HOSTNAME_TAG="$(hostname -s)"
BACKUP_NAME="axion-ia-pg-${BACKUP_TYPE}-${DATE_TAG}-${HOSTNAME_TAG}.sql.gz.enc"
BACKUP_PATH="${BACKUP_DIR}/${BACKUP_NAME}"

REMOTE_PATH="/backups/postgres/${BACKUP_TYPE}/${BACKUP_NAME}"

# Retention policy par type
case "${BACKUP_TYPE}" in
  daily)   RETENTION_COUNT=7 ;;
  weekly)  RETENTION_COUNT=4 ;;
  monthly) RETENTION_COUNT=12 ;;
  *)       echo "❌ Type inconnu : ${BACKUP_TYPE} (daily|weekly|monthly)"; exit 1 ;;
esac

# ─── Helpers ─────────────────────────────────────────────────────────────────

notify_telegram() {
  local message="$1"
  local emoji="${2:-🔵}"
  if [[ -n "${TELEGRAM_BOT_TOKEN:-}" && -n "${TELEGRAM_CHAT_ID:-}" ]]; then
    curl -fsS -X POST "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage" \
      -d "chat_id=${TELEGRAM_CHAT_ID}" \
      -d "parse_mode=HTML" \
      -d "text=${emoji} <b>[BACKUP]</b> ${message}" > /dev/null || true
  fi
}

require_env() {
  local var="$1"
  if [[ -z "${!var:-}" ]]; then
    echo "❌ Variable d'environnement requise : ${var}"
    notify_telegram "Backup KO : ${var} manquante" "🔴"
    record_fail "missing_env:${var}"
    exit 1
  fi
}

# ─── Anti-spam fail consécutifs (cf. audit D5+D6 P1-9) ──────────────────────
# Compte fails consécutifs pour escalader alerte si ≥ 2 (=> 🔴 CASCADING).
# Reset compteur sur succès (record_success).
FAIL_COUNT_FILE="${FAIL_COUNT_FILE:-/var/log/backup-fails-count.log}"

record_fail() {
  local reason="$1"
  mkdir -p "$(dirname "${FAIL_COUNT_FILE}")" 2>/dev/null || true
  local count=$(cat "${FAIL_COUNT_FILE}" 2>/dev/null || echo 0)
  count=$((count + 1))
  echo "${count}" > "${FAIL_COUNT_FILE}"
  if [ "${count}" -ge 2 ]; then
    notify_telegram "🔴🔴 CASCADING FAIL — ${count} backups consécutifs échoués (dernière raison : ${reason}). Investigation prio P0 requise." "🔴"
  fi
}

record_success() {
  if [ -f "${FAIL_COUNT_FILE}" ]; then
    local count=$(cat "${FAIL_COUNT_FILE}" 2>/dev/null || echo 0)
    if [ "${count}" -ge 1 ]; then
      notify_telegram "🟢 [BACKUP] Recovery OK après ${count} échecs consécutifs" "🟢"
    fi
    rm -f "${FAIL_COUNT_FILE}"
  fi
}

# ─── Restore mode ────────────────────────────────────────────────────────────

if [[ "${1:-}" == "--restore" ]]; then
  echo "▶ Restore depuis ${RESTORE_FILE}…"
  require_env BACKUP_ENCRYPTION_PASSPHRASE
  require_env DATABASE_URL
  # La copie en clair n'est lisible que par son propriétaire.
  umask 077

  if [[ ! -f "${BACKUP_DIR}/${RESTORE_FILE}" ]]; then
    echo "  ⤓ Téléchargement Hetzner Storage Box…"
    require_env HETZNER_STORAGE_USER
    require_env HETZNER_STORAGE_HOST
    mkdir -p "${BACKUP_DIR}"
    rsync -avz "${HETZNER_STORAGE_USER}@${HETZNER_STORAGE_HOST}:/backups/postgres/${BACKUP_TYPE}/${RESTORE_FILE}" \
      "${BACKUP_DIR}/${RESTORE_FILE}"
  fi

  echo "  🔓 Déchiffrement AES-256…"
  # Phrase précédente (rotation) : seulement si la bibliothèque est à côté du script.
  PHRASE_SAUVEGARDE_VAR=BACKUP_ENCRYPTION_PASSPHRASE
  if [ -f "$(dirname "$0")/lib-dechiffrer-sauvegarde.sh" ]; then
    # shellcheck source=scripts/lib-dechiffrer-sauvegarde.sh
    source "$(dirname "$0")/lib-dechiffrer-sauvegarde.sh"
    choisir_phrase_sauvegarde "${BACKUP_DIR}/${RESTORE_FILE}"
  elif [ -n "${BACKUP_ENCRYPTION_PASSPHRASE_PRECEDENTE:-}" ]; then
    echo "⚠️ lib-dechiffrer-sauvegarde.sh absente à côté du script : la phrase précédente ne sera pas essayée" >&2
  fi
  export BACKUP_ENCRYPTION_PASSPHRASE
  # La copie en clair ne reste pas sur le disque, même si psql échoue.
  trap 'rm -f "${BACKUP_DIR}/restore.sql"' EXIT
  # Un reste d'un essai précédent garderait ses anciens droits : on repart d'un fichier neuf.
  rm -f "${BACKUP_DIR}/restore.sql"
  openssl enc -aes-256-cbc -d -pbkdf2 -iter 100000 \
    -in "${BACKUP_DIR}/${RESTORE_FILE}" \
    -pass "env:${PHRASE_SAUVEGARDE_VAR}" \
    | gunzip > "${BACKUP_DIR}/restore.sql"

  echo "  ⏳ psql (arrêt à la première erreur, tout ou rien)…"
  # `?schema=public` est un réglage Prisma que psql refuse (comme dans backup-postgres-r2.sh).
  if ! psql -X -v ON_ERROR_STOP=1 --single-transaction "${DATABASE_URL%%\?*}" < "${BACKUP_DIR}/restore.sql"; then
    echo "❌ Restauration en échec : arrêt à la première erreur, rien n'a été gardé."
    notify_telegram "Restore KO depuis ${RESTORE_FILE}" "🔴"
    exit 1
  fi

  rm -f "${BACKUP_DIR}/restore.sql"
  echo "✅ Restore terminé. Vérifier les données critiques."
  notify_telegram "Restore terminé depuis ${RESTORE_FILE}" "🟢"
  exit 0
fi

# ─── Backup mode ─────────────────────────────────────────────────────────────

echo "▶ Backup ${BACKUP_TYPE} → ${BACKUP_NAME}"

require_env DATABASE_URL
require_env BACKUP_ENCRYPTION_PASSPHRASE
require_env HETZNER_STORAGE_USER
require_env HETZNER_STORAGE_HOST

mkdir -p "${BACKUP_DIR}"

# 1. pg_dump → gzip → AES-256
echo "  📦 pg_dump + gzip + chiffrement AES-256…"
START_TS=$(date +%s)

# pg_dump format custom + gzip + openssl chiffrement passphrase
pg_dump "${DATABASE_URL}" \
    --no-owner \
    --no-privileges \
    --format=plain \
    --encoding=UTF-8 \
  | gzip -9 \
  | openssl enc -aes-256-cbc -salt -pbkdf2 -iter 100000 \
      -pass "pass:${BACKUP_ENCRYPTION_PASSPHRASE}" \
      -out "${BACKUP_PATH}"

DURATION=$(( $(date +%s) - START_TS ))
SIZE_HUMAN=$(du -h "${BACKUP_PATH}" | cut -f1)
echo "  ✅ Dump local : ${SIZE_HUMAN} en ${DURATION}s"

# 2. Upload Hetzner Storage Box (rsync over SSH)
echo "  ⤴ Upload Hetzner Storage Box…"
rsync -avz --partial-dir=.partial \
  "${BACKUP_PATH}" \
  "${HETZNER_STORAGE_USER}@${HETZNER_STORAGE_HOST}:${REMOTE_PATH}"

# 3. Vérification taille remote == local (anti-corruption transit)
LOCAL_SIZE=$(stat -c%s "${BACKUP_PATH}")
REMOTE_SIZE=$(ssh "${HETZNER_STORAGE_USER}@${HETZNER_STORAGE_HOST}" "stat -c%s ${REMOTE_PATH}" 2>/dev/null || echo 0)
if [[ "${LOCAL_SIZE}" != "${REMOTE_SIZE}" ]]; then
  echo "❌ Taille remote ≠ local (${LOCAL_SIZE} vs ${REMOTE_SIZE})"
  notify_telegram "Backup ${BACKUP_TYPE} CORRUPTION transit (${LOCAL_SIZE}≠${REMOTE_SIZE})" "🔴"
  record_fail "size_mismatch:${LOCAL_SIZE}!=${REMOTE_SIZE}"
  exit 1
fi

# 4. Rotation : on garde les N plus récents pour ce type
echo "  🗑  Rotation (garde ${RETENTION_COUNT} plus récents)…"
ssh "${HETZNER_STORAGE_USER}@${HETZNER_STORAGE_HOST}" "
  cd /backups/postgres/${BACKUP_TYPE} 2>/dev/null || exit 0
  ls -t axion-ia-pg-${BACKUP_TYPE}-*.sql.gz.enc 2>/dev/null | tail -n +$((RETENTION_COUNT + 1)) | xargs -r rm -f
"

# 5. Cleanup local (on n'a besoin que sur remote)
rm -f "${BACKUP_PATH}"

# 6. Telegram OK + reset compteur fails consécutifs
record_success
report_backup_run "success" "${LOCAL_SIZE}" "${DURATION}" "storagebox" "${REMOTE_PATH}" 2>/dev/null || true
healthcheck_ping 2>/dev/null || true
notify_telegram "Backup ${BACKUP_TYPE} OK : ${SIZE_HUMAN} en ${DURATION}s → ${REMOTE_PATH}" "🟢"
echo "✅ Backup terminé."
