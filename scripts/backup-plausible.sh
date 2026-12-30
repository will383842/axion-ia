#!/usr/bin/env bash
# Backup Plausible (Postgres config + ClickHouse events) chiffré → R2 (ADR 0032).
#
# Analytics : perte tolérable → rétention courte. ClickHouse peut être volumineux.
# ⚠️ Deux définitions compose coexistent (infra/plausible/ vs docker/monitoring/) :
# cibler la stack RÉELLEMENT déployée via les env *_CONTAINER (cf. CRON-VPS-INVENTORY).
#
# Variables requises : BACKUP_ENCRYPTION_PASSPHRASE, R2_* (BUCKET_NAME/ENDPOINT/keys)
# Optionnel :
#   PLAUSIBLE_PG_CONTAINER (défaut axion-ia-plausible-pg), PLAUSIBLE_PG_USER (défaut postgres),
#   PLAUSIBLE_PG_DB (défaut plausible_db)
#   PLAUSIBLE_CH_CONTAINER (défaut axion-ia-plausible-ch), PLAUSIBLE_CH_DB (défaut plausible_events_db)
#   PLAUSIBLE_CH_USER / PLAUSIBLE_CH_PASSWORD
#   TELEGRAM_*, HEALTHCHECK_URL_PLAUSIBLE_PG / _PLAUSIBLE_CLICKHOUSE, BACKUP_REPORT_*
#
#   TELEGRAM_SUCCES=non : pas de message quand tout va bien (les échecs partent toujours)
#
# Usage : bash scripts/backup-plausible.sh [--type daily|weekly|monthly]

set -euo pipefail

case "${1:-}" in --type) BACKUP_TYPE="${2:-daily}" ;; daily|weekly|monthly) BACKUP_TYPE="$1" ;; esac
BACKUP_TYPE="${BACKUP_TYPE:-daily}"

PLAUSIBLE_PG_CONTAINER="${PLAUSIBLE_PG_CONTAINER:-axion-ia-plausible-pg}"
PLAUSIBLE_PG_USER="${PLAUSIBLE_PG_USER:-postgres}"
PLAUSIBLE_PG_DB="${PLAUSIBLE_PG_DB:-plausible_db}"
PLAUSIBLE_CH_CONTAINER="${PLAUSIBLE_CH_CONTAINER:-axion-ia-plausible-ch}"
PLAUSIBLE_CH_DB="${PLAUSIBLE_CH_DB:-plausible_events_db}"

# Source la lib avec un composant générique ; on POST deux runs distincts.
COMPONENT="plausible_pg"
COMPONENT_LABEL="PLAUSIBLE BASE" # chaque moitié signe ses messages
source "$(dirname "$0")/backup-lib.sh"

WORK_DIR="$(mktemp -d -t axion-ia-plausible-XXXXXX)"
# `|| true` : juste après une fusion, la bibliothèque téléchargée peut être plus ancienne que ce script.
trap 'code=$?; rm -rf "${WORK_DIR}"; signaler_sortie "${code}" || true' EXIT
ECHECS="" # les moitiés ratées ; vide si tout est fait
RETENTION_COUNT="${PLAUSIBLE_RETENTION:-7}"

healthcheck_ping "/start"
require_var BACKUP_ENCRYPTION_PASSPHRASE
require_var R2_ACCESS_KEY_ID
require_var R2_SECRET_ACCESS_KEY
require_var R2_BUCKET_NAME
require_var R2_ENDPOINT

# ─── 1. Postgres Plausible ───────────────────────────────────────────────────
START_TS=$(date +%s)
PG_NAME="axion-ia-plausible-pg-${BACKUP_TYPE}-${DATE_TAG}-${HOSTNAME_TAG}.dump.gz.enc"
PG_RAISON=""
echo "→ pg_dump Plausible (${PLAUSIBLE_PG_CONTAINER}/${PLAUSIBLE_PG_DB})"
if docker exec "${PLAUSIBLE_PG_CONTAINER}" sh -c \
     "pg_dump --format=custom --no-owner --no-acl -U '${PLAUSIBLE_PG_USER}' '${PLAUSIBLE_PG_DB}'" 2>/dev/null \
     | gzip -9 | encrypt_aes > "${WORK_DIR}/${PG_NAME}"; then
  PG_BYTES=$(stat -c%s "${WORK_DIR}/${PG_NAME}")
  PG_KEY="plausible/pg/${BACKUP_TYPE}/${PG_NAME}"
  if upload_r2 "${WORK_DIR}/${PG_NAME}" "${R2_BUCKET_NAME}" "${PG_KEY}"; then
    prune_r2 "${R2_BUCKET_NAME}" "plausible/pg/${BACKUP_TYPE}/" "${RETENTION_COUNT}"
    record_success
    report_backup_run "success" "${PG_BYTES}" "$(( $(date +%s) - START_TS ))" "r2" "${PG_KEY}"
    healthcheck_ping
    echo "  ✅ PG OK ($(du -h "${WORK_DIR}/${PG_NAME}" | cut -f1))"
  else
    PG_RAISON="pg_r2_upload"
  fi
else
  PG_RAISON="plausible_pg_dump_failed"
fi
# Un échec de la base n'empêche pas de copier les visites : il est dit, et rappelé à la fin.
if [ -n "${PG_RAISON}" ]; then
  echo "  ❌ PG en échec (${PG_RAISON})"
  record_fail "${PG_RAISON}"
  report_backup_run "failed" "null" "$(( $(date +%s) - START_TS ))" "r2" "" "${PG_RAISON}"
  ECHECS="base"
fi

# ─── 2. ClickHouse events ────────────────────────────────────────────────────
COMPONENT="plausible_clickhouse"
COMPONENT_LABEL="PLAUSIBLE VISITES"
# Composant suivant : ce qui a été dit de la base ne vaut pas pour les visites.
DERNIER_ECHEC="" ECHEC_RAPPORTE="" CONSECUTIVE_FAILURES=0
ETAPE="export_visites"
CH_ECHEC=""
CH_RESERVE="" # ce qui manque à la copie ClickHouse, en clair ; vide si rien ne manque
START_TS=$(date +%s)
CH_NAME="axion-ia-plausible-ch-${BACKUP_TYPE}-${DATE_TAG}-${HOSTNAME_TAG}.sql.gz.enc"
echo "→ Export ClickHouse (${PLAUSIBLE_CH_CONTAINER}/${PLAUSIBLE_CH_DB})"
CH_AUTH=""
[ -n "${PLAUSIBLE_CH_USER:-}" ] && CH_AUTH="--user ${PLAUSIBLE_CH_USER}"
[ -n "${PLAUSIBLE_CH_PASSWORD:-}" ] && CH_AUTH="${CH_AUTH} --password ${PLAUSIBLE_CH_PASSWORD}"
ch_requete() {
  docker exec "${PLAUSIBLE_CH_CONTAINER}" sh -c "clickhouse-client ${CH_AUTH} --query \"$1\"" 2>/dev/null
}
# État des suppressions d'une table : change quand l'une est demandée, avance ou se termine.
ch_suppressions() {
  ch_requete "SELECT arrayStringConcat(arraySort(groupArray(concat(mutation_id, ':', toString(is_done), ':', toString(parts_to_do)))), ',') FROM system.mutations WHERE database = '${PLAUSIBLE_CH_DB}' AND table = '$1'" || true
}
# Export logique : un CREATE par objet, ses données au format Native, et `ch_lignes.tsv`
# (table, moteur, lignes attendues) que le test de restauration compare à ce qu'il a relu.
# ⚠️ ClickHouse masque le mot de passe des dictionnaires dans les CREATE : voir
# `docs/runbooks/R33-disaster-recovery-cold-start.md`, étape 4, avant toute restauration.
if ch_requete "SHOW TABLES FROM ${PLAUSIBLE_CH_DB}" > "${WORK_DIR}/ch_tables.txt"; then
  CH_INCOMPLETES=0 CH_INCONNUES=0
  # `backup-lib.sh` est téléchargé à part : juste après une fusion, il peut être plus ancien que ce script.
  CH_COMPTE_POSSIBLE=1
  declare -F requete_compte_clickhouse >/dev/null || CH_COMPTE_POSSIBLE=0
  ch_requete "SELECT name, engine FROM system.tables WHERE database = '${PLAUSIBLE_CH_DB}'" \
    > "${WORK_DIR}/ch_moteurs.tsv" || true
  : > "${WORK_DIR}/ch_lignes.tsv"
  while IFS= read -r tbl; do
    [ -z "${tbl}" ] && continue
    ch_requete "SHOW CREATE TABLE ${PLAUSIBLE_CH_DB}.${tbl} FORMAT TSVRaw" >> "${WORK_DIR}/ch_schema.sql"
    echo ";" >> "${WORK_DIR}/ch_schema.sql"
    moteur="$(awk -F'\t' -v t="${tbl}" '$1 == t {print $2}' "${WORK_DIR}/ch_moteurs.tsv")"
    # Un dictionnaire et une vue se remplissent tout seuls : rien à compter, rien à perdre.
    case "${moteur}" in Dictionary | *View) donnees=0 ;; *) donnees=1 ;; esac
    requete=""
    if [ "${donnees}" -eq 1 ] && [ "${CH_COMPTE_POSSIBLE}" -eq 1 ]; then
      requete="$(requete_compte_clickhouse "${moteur}" "${PLAUSIBLE_CH_DB}.${tbl}")"
    fi
    # Compté AVANT l'export : le trafic ne peut qu'ajouter des lignes entre les deux. Seule une
    # suppression (site ou import retiré dans Plausible) peut en ôter : si ClickHouse en a enregistré
    # une pendant ce temps, on recompte et on réexporte, trois passages au plus. Sans suppression
    # enregistrée, l'attente n'est jamais abaissée : ce serait cacher une perte.
    passage=0
    while :; do
      passage=$((passage + 1))
      suppressions="$(ch_suppressions "${tbl}")"
      lignes=""
      [ -n "${requete}" ] && lignes="$(ch_requete "${requete}" || true)"
      exportee=1
      ch_requete "SELECT * FROM ${PLAUSIBLE_CH_DB}.${tbl} FORMAT Native" \
        | base64 > "${WORK_DIR}/ch_${tbl}.native.b64" || exportee=0
      if [ "${donnees}" -eq 0 ] || [ "${passage}" -ge 3 ] \
        || [ "$(ch_suppressions "${tbl}")" = "${suppressions}" ]; then break; fi
      sleep "${PLAUSIBLE_CH_PAUSE_S:-5}"
    done
    [ "${donnees}" -eq 1 ] || continue
    printf '%s\t%s\t%s\n' "${tbl}" "${moteur}" "${lignes:-inconnu}" >> "${WORK_DIR}/ch_lignes.tsv"
    [ -n "${lignes}" ] || CH_INCONNUES=$((CH_INCONNUES + 1))
    [ "${exportee}" -eq 1 ] || CH_INCOMPLETES=$((CH_INCOMPLETES + 1))
  done < "${WORK_DIR}/ch_tables.txt"
  tar -C "${WORK_DIR}" -cf - ch_schema.sql ch_tables.txt ch_lignes.tsv $(cd "${WORK_DIR}" && ls ch_*.native.b64 2>/dev/null) \
    | gzip -9 | encrypt_aes > "${WORK_DIR}/${CH_NAME}"
  # Une table non lue ou non comptée ne jette pas les autres, mais ne passe plus pour une réussite :
  # ni dans la console, ni sur Telegram.
  CH_STATUT="success" CH_RAISON="" CH_SIGNE="✅"
  if [ "${CH_INCONNUES}" -gt 0 ]; then
    CH_RAISON="lignes_non_comptees_${CH_INCONNUES}_table"
    CH_RESERVE="${CH_INCONNUES} table(s) sans nombre de lignes, le test de restauration refusera cette copie"
    if [ "${CH_COMPTE_POSSIBLE}" -eq 0 ]; then
      CH_RAISON="${CH_RAISON}, bibliotheque_ancienne"
      CH_RESERVE="${CH_RESERVE} (bibliothèque de sauvegarde ancienne)"
    fi
  fi
  if [ "${CH_INCOMPLETES}" -gt 0 ]; then
    CH_RAISON="export_incomplet_${CH_INCOMPLETES}_table${CH_RAISON:+, ${CH_RAISON}}"
    CH_RESERVE="copie ClickHouse partielle, ${CH_INCOMPLETES} table(s) mal exportée(s)${CH_RESERVE:+ ; ${CH_RESERVE}}"
  fi
  [ -z "${CH_RESERVE}" ] || CH_STATUT="warning" CH_SIGNE="⚠️ ${CH_RESERVE} :"
  CH_BYTES=$(stat -c%s "${WORK_DIR}/${CH_NAME}")
  CH_KEY="plausible/ch/${BACKUP_TYPE}/${CH_NAME}"
  if upload_r2 "${WORK_DIR}/${CH_NAME}" "${R2_BUCKET_NAME}" "${CH_KEY}"; then
    prune_r2 "${R2_BUCKET_NAME}" "plausible/ch/${BACKUP_TYPE}/" "${RETENTION_COUNT}"
    record_success
    report_backup_run "${CH_STATUT}" "${CH_BYTES}" "$(( $(date +%s) - START_TS ))" "r2" "${CH_KEY}" "${CH_RAISON}"
    healthcheck_ping
    echo "  ${CH_SIGNE} ClickHouse ($(du -h "${WORK_DIR}/${CH_NAME}" | cut -f1))"
  else
    CH_ECHEC="ch_r2_upload"
  fi
else
  CH_ECHEC="plausible_ch_export_failed"
fi
if [ -n "${CH_ECHEC}" ]; then
  echo "  ❌ ClickHouse en échec (${CH_ECHEC})"
  record_fail "${CH_ECHEC}"
  report_backup_run "failed" "null" "$(( $(date +%s) - START_TS ))" "r2" "" "${CH_ECHEC}"
  ECHECS="${ECHECS:+${ECHECS}, }visites"
fi

# ─── Bilan ───────────────────────────────────────────────────────────────────
# Tout est déjà rapporté, moitié par moitié : la sortie n'a plus qu'à faire le ménage.
trap 'rm -rf "${WORK_DIR}"' EXIT
COMPONENT_LABEL="PLAUSIBLE"
if [ -n "${CH_RESERVE}" ] && [ -z "${CH_ECHEC}" ]; then
  notify_telegram "Plausible ${BACKUP_TYPE} : ${CH_RESERVE}" "🟠"
fi
if [ -n "${ECHECS}" ]; then
  # Le message 🔴 est déjà parti : surtout pas de « 🟢 OK » derrière.
  echo "❌ Backup Plausible en échec : ${ECHECS}."
  exit 1
fi
if [ -z "${CH_RESERVE}" ]; then
  [ "${TELEGRAM_SUCCES:-oui}" = "non" ] || notify_telegram "Plausible OK ${BACKUP_TYPE}" "🟢"
  echo "✅ Backup Plausible terminé."
else
  echo "⚠️ Backup Plausible terminé : ${CH_RESERVE}."
fi
