#!/usr/bin/env bash
# Test de restauration de Plausible ClickHouse (événements, sessions) depuis R2.
#
# Copie : `plausible/ch/daily/…sql.gz.enc`, écrite par `backup-plausible.sh`. Malgré son nom, c'est un
# tar : `ch_tables.txt` (noms), `ch_schema.sql` (un CREATE par table, dans le même ordre, séparés par
# une ligne « ; ») et `ch_<table>.native.b64` (données au format Native, en base64).
#
# ⚠️ La sauvegarde tolère l'échec d'un SELECT (`|| true`) : une table vide dans la copie ne se distingue
# pas d'une table non lue, et un export interrompu garde une partie des lignes. D'où trois contrôles : au
# moins un événement ET une session, les derniers à moins de 72 h de la copie, et le nombre de tables vides
# affiché. Une coupure qui n'emporterait que des lignes anciennes resterait invisible.
#
# Variables : R2_*, BACKUP_ENCRYPTION_PASSPHRASE. Demande docker et jq.
set -euo pipefail

ICI="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=scripts/backup-lib.sh
source "${ICI}/backup-lib.sh"
# shellcheck source=scripts/restore-drill-lib.sh
source "${ICI}/restore-drill-lib.sh"
for v in R2_ACCESS_KEY_ID R2_SECRET_ACCESS_KEY R2_ENDPOINT R2_BUCKET_NAME \
  BACKUP_ENCRYPTION_PASSPHRASE; do require_var "$v"; done

# Même version que `infra/plausible/docker-compose.yml` (vérifié par un test).
IMAGE="${DRILL_CH_IMAGE:-mirror.gcr.io/clickhouse/clickhouse-server:24.3-alpine}"
BASE=plausible_events_db
CONTENEUR="drill-clickhouse-$$"
ECART_MAX_HEURES=72

preparer_travail
trap 'docker rm -f "${CONTENEUR}" >/dev/null 2>&1 || true; rm -rf "${WORK}"' EXIT

echo "── 1/4 · dernière copie"
derniere_copie "plausible/ch/daily/" '^axion-ia-plausible-ch-daily-[0-9]{8}-[0-9]{6}-.*\.sql\.gz\.enc$'
exiger_place $((DERNIERE_TAILLE * 15))

echo "── 2/4 · déchiffrement"
mkdir "${WORK}/copie" "${WORK}/ordres"
lire_copie | tar -C "${WORK}/copie" -xf - 2>/dev/null || copie_illisible
{ [ -s "${WORK}/copie/ch_tables.txt" ] && [ -s "${WORK}/copie/ch_schema.sql" ]; } ||
  echec copie_incomplete "La liste des tables ou leur schéma manque"
mapfile -t TABLES < <(grep -v '^$' "${WORK}/copie/ch_tables.txt")
awk -v d="${WORK}/ordres" '$0 == ";" {n++; next} {print > (d "/" n+0 ".sql")}' "${WORK}/copie/ch_schema.sql"
echo "   ${#TABLES[@]} table(s) annoncée(s)"
for i in "${!TABLES[@]}"; do
  [[ "${TABLES[$i]}" =~ ^[A-Za-z0-9_]+$ ]] || echec copie_incomplete "Nom de table inattendu"
  { [ -s "${WORK}/ordres/${i}.sql" ] && [ -f "${WORK}/copie/ch_${TABLES[$i]}.native.b64" ]; } ||
    echec copie_incomplete "Une table annoncée n'a pas son schéma ou ses données"
done

echo "── 3/4 · restauration dans un ClickHouse jetable, sans réseau"
docker run -d --name "${CONTENEUR}" --network none "${IMAGE}" >/dev/null 2>&1 ||
  echec clickhouse_indisponible "Le ClickHouse jetable n'a pas démarré"
# Aucun message brut de ClickHouse : il peut citer des données.
ch() { docker exec -i "${CONTENEUR}" clickhouse-client "$@" 2>/dev/null; }
pret=0
for _ in $(seq 1 60); do
  if ch --query "SELECT 1" >/dev/null; then pret=1; break; fi
  sleep 1
done
[ "${pret}" -eq 1 ] || echec clickhouse_indisponible "Le ClickHouse jetable ne répond pas"
ch --query "CREATE DATABASE IF NOT EXISTS ${BASE}" ||
  echec clickhouse_indisponible "Création de la base jetable impossible"

# creer <genre…> : crée les objets de ces genres. Plusieurs passages, car une colonne peut lire un
# dictionnaire créé plus loin dans l'ordre alphabétique.
creer() {
  local reste=() suivant=() i
  for i in "${!TABLES[@]}"; do
    if grep -qE "^CREATE ($1) " < <(head -1 "${WORK}/ordres/${i}.sql"); then reste+=("$i"); fi
  done
  while [ "${#reste[@]}" -gt 0 ]; do
    suivant=()
    for i in "${reste[@]}"; do
      ch --multiquery <"${WORK}/ordres/${i}.sql" >/dev/null || suivant+=("$i")
    done
    [ "${#suivant[@]}" -lt "${#reste[@]}" ] ||
      echec restauration_en_erreur "${#suivant[@]} table(s) n'ont pas pu être recréées"
    reste=("${suivant[@]}")
  done
}
creer "TABLE|DICTIONARY"
# Les données ne vont que dans les vraies tables : un dictionnaire se remplit tout seul.
CHARGEES=0
for i in "${!TABLES[@]}"; do
  grep -q '^CREATE TABLE ' < <(head -1 "${WORK}/ordres/${i}.sql") || continue
  t="${TABLES[$i]}"
  [ -s "${WORK}/copie/ch_${t}.native.b64" ] || continue
  base64 -d "${WORK}/copie/ch_${t}.native.b64" |
    ch --max_partitions_per_insert_block 0 --query "INSERT INTO ${BASE}.${t} FORMAT Native" ||
    echec restauration_en_erreur "Les données d'une table ont été refusées"
  CHARGEES=$((CHARGEES + 1))
done
# Après les données : une vue matérialisée posée avant les compterait deux fois.
creer "VIEW|MATERIALIZED VIEW"
echo "   ${CHARGEES} table(s) rechargée(s)"

echo "── 4/4 · contenu"
VIDES="$(ch --query "SELECT count() FROM system.tables WHERE database = '${BASE}' AND total_rows = 0" || true)"
echo "   ${VIDES:-?} table(s) vide(s)"
TOTAL=0
# <table>:<colonne de date>
for paire in events_v2:timestamp sessions_v2:start; do
  t="${paire%%:*}"
  n="$(ch --query "SELECT count() FROM ${BASE}.${t}" || true)"
  [[ "${n}" =~ ^[0-9]+$ ]] || echec table_absente "Table attendue absente ou illisible"
  echo "   ${t} : ${n}"
  [ "${n}" -ge 1 ] || echec copie_vide "Base restaurée mais vide : aucun événement ou aucune session"
  dernier="$(ch --query "SELECT toUnixTimestamp(max(${paire##*:})) FROM ${BASE}.${t}" || true)"
  [[ "${dernier}" =~ ^[0-9]+$ ]] || echec table_absente "Date de la dernière ligne illisible"
  ecart=$(((DERNIERE_EPOCH - dernier) / 3600))
  echo "   ${t} : dernière ligne ${ecart} h avant la copie"
  [ "${ecart}" -lt "${ECART_MAX_HEURES}" ] ||
    echec donnees_anciennes "Dernière ligne à plus de ${ECART_MAX_HEURES} h de la copie : export sans doute incomplet"
  TOTAL=$((TOTAL + n))
done
reussite "${TOTAL}" "Plausible ClickHouse se restaure : ${TOTAL} lignes d'événements et de sessions"
