#!/usr/bin/env bash
# Test de restauration de Plausible ClickHouse (événements, sessions) depuis R2.
#
# Copie : `plausible/ch/daily/…sql.gz.enc`, écrite par `backup-plausible.sh`. Malgré son nom, c'est un
# tar : `ch_tables.txt` (noms), `ch_schema.sql` (un CREATE par table, dans le même ordre, séparés par
# une ligne « ; ») et `ch_<table>.native.b64` (données au format Native, en base64).
#
# Depuis le 2026-12-28, `ch_lignes.tsv` donne en plus les lignes attendues par table : chaque table relue
# doit en avoir AU MOINS autant (le trafic en ajoute pendant la sauvegarde). Une table sans compte, ou au
# compte « inconnu », fait échouer le test : elle pourrait être vide sans que rien le dise. Une copie plus
# ancienne n'a pas ce fichier et reste lisible : une table vide ne s'y distingue pas d'une table non lue.
# D'où trois contrôles gardés pour toutes : au moins un événement ET une session, les derniers à moins de
# 72 h de la copie, et le nombre de tables vides affiché.
#
# ⚠️ ClickHouse masque le mot de passe des dictionnaires dans la copie (`PASSWORD '[HIDDEN]'`). Laissé tel
# quel, il fait refuser les données de `events_v2` et `sessions_v2`, dont une colonne calculée lit ces
# dictionnaires (code 516, échec du 2026-12-28). On fait donc ici le geste d'une vraie reprise : le
# remplacer par le mot de passe du nouveau serveur.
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

# Même version que `docker/monitoring/docker-compose.monitoring.yml` (vérifié par un test).
IMAGE="${DRILL_CH_IMAGE:-mirror.gcr.io/clickhouse/clickhouse-server:24.12-alpine}"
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
# Hexadécimal : sans danger dans `sed`. Le client du conteneur lit la même variable.
MOT_DE_PASSE="$(openssl rand -hex 16)"
sed -i "/^CREATE DICTIONARY /,\$ s/ PASSWORD '\[HIDDEN\]'/ PASSWORD '${MOT_DE_PASSE}'/" "${WORK}"/ordres/*.sql
docker run -d --name "${CONTENEUR}" --network none -e CLICKHOUSE_USER=default \
  -e CLICKHOUSE_PASSWORD="${MOT_DE_PASSE}" "${IMAGE}" >/dev/null 2>&1 ||
  echec clickhouse_indisponible "Le ClickHouse jetable n'a pas démarré"
# Aucun message brut de ClickHouse : il peut citer des données. `cause_clickhouse` n'en lit que le numéro.
ch() { docker exec -i "${CONTENEUR}" clickhouse-client "$@" 2>"${WORK}/ch.err"; }
cause_clickhouse() { # « code ClickHouse 516 (AUTHENTICATION_FAILED) » ; le nom vient du serveur, pas du message
  local code nom
  code="$(sed -nE 's/^(Error on processing query: )?Code: ([0-9]{1,4})\. DB::.*/\2/p' "${WORK}/ch.err" | head -1)"
  [ -n "${code}" ] || { echo "sans code ClickHouse"; return 0; }
  nom="$(ch --query "SELECT errorCodeToName(${code})" </dev/null || true)"
  [[ "${nom}" =~ ^[A-Z0-9_]+$ ]] || nom="nom inconnu"
  echo "code ClickHouse ${code} (${nom})"
}
objet() { objet_public "$(sed -nE '1s/^CREATE ([A-Z ]+) .*/\1/p' "${WORK}/ordres/$1.sql")" "${TABLES[$1]}"; }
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
  local reste=() suivant=() i cause
  for i in "${!TABLES[@]}"; do
    if grep -qE "^CREATE ($1) " < <(head -1 "${WORK}/ordres/${i}.sql"); then reste+=("$i"); fi
  done
  while [ "${#reste[@]}" -gt 0 ]; do
    suivant=() cause=""
    for i in "${reste[@]}"; do
      ch --multiquery <"${WORK}/ordres/${i}.sql" >/dev/null && continue
      suivant+=("$i")
      [ -n "${cause}" ] || cause="$(objet "$i") : $(cause_clickhouse)"
    done
    [ "${#suivant[@]}" -lt "${#reste[@]}" ] ||
      echec restauration_en_erreur "${#suivant[@]} objet(s) non recréé(s) ; premier : ${cause}"
    reste=("${suivant[@]}")
  done
}
creer "TABLE|DICTIONARY"
# Sans fusion, chaque table garde exactement les lignes de la copie : les comptes sont comparables.
ch --query "SYSTEM STOP MERGES" || echec clickhouse_indisponible "Réglage refusé : $(cause_clickhouse)"
# Les données ne vont que dans les vraies tables : un dictionnaire se remplit tout seul.
CHARGEES=0
for i in "${!TABLES[@]}"; do
  grep -q '^CREATE TABLE ' < <(head -1 "${WORK}/ordres/${i}.sql") || continue
  t="${TABLES[$i]}"
  [ -s "${WORK}/copie/ch_${t}.native.b64" ] || continue
  base64 -d "${WORK}/copie/ch_${t}.native.b64" |
    ch --max_partitions_per_insert_block 0 --optimize_on_insert 0 --query "INSERT INTO ${BASE}.${t} FORMAT Native" ||
    echec restauration_en_erreur "Données refusées, $(objet "$i") : $(cause_clickhouse)"
  CHARGEES=$((CHARGEES + 1))
done
# Après les données : une vue matérialisée posée avant les compterait deux fois.
creer "VIEW|MATERIALIZED VIEW"
echo "   ${CHARGEES} table(s) rechargée(s)"

echo "── 4/4 · contenu"
VIDES="$(ch --query "SELECT count() FROM system.tables WHERE database = '${BASE}' AND total_rows = 0" || true)"
echo "   ${VIDES:-?} table(s) vide(s)"
if [ -f "${WORK}/copie/ch_lignes.tsv" ]; then
  COMPAREES=" "
  while IFS=$'\t' read -r t moteur attendu; do
    [[ "${t}" =~ ^[A-Za-z0-9_]+$ && "${moteur}" =~ ^[A-Za-z]*$ ]] ||
      echec copie_incomplete "Liste des lignes attendues illisible"
    [[ "${attendu}" =~ ^-?[0-9]+$ ]] || continue
    n="$(ch --query "$(requete_compte_clickhouse "${moteur}" "${BASE}.${t}")" </dev/null || true)"
    [[ "${n}" =~ ^-?[0-9]+$ ]] ||
      echec table_absente "Comptage impossible, $(objet_public TABLE "${t}") : $(cause_clickhouse)"
    [ "${n}" -ge "${attendu}" ] ||
      echec lignes_manquantes "$(objet_public TABLE "${t}") : ${n} ligne(s) relue(s), ${attendu} attendue(s). Perte, ou suppression pendant la sauvegarde : refaire une sauvegarde, puis relancer ce test"
    COMPAREES="${COMPAREES}${t} "
  done <"${WORK}/copie/ch_lignes.tsv"
  # On part des tables recréées, pas de la liste : une table qui n'y figure pas est aussi « inconnue ».
  COMPLETES=0 INCONNUES=0
  for i in "${!TABLES[@]}"; do
    grep -q '^CREATE TABLE ' < <(head -1 "${WORK}/ordres/${i}.sql") || continue
    case "${COMPAREES}" in
      *" ${TABLES[$i]} "*) COMPLETES=$((COMPLETES + 1)) ;;
      *) INCONNUES=$((INCONNUES + 1)) ;;
    esac
  done
  echo "   ${COMPLETES} table(s) au complet"
  [ "${INCONNUES}" -eq 0 ] ||
    echec lignes_inconnues "${INCONNUES} table(s) sans nombre de lignes attendu : impossible de savoir si elles sont complètes. Refaire une sauvegarde, puis relancer ce test"
else
  echo "   copie sans nombre de lignes attendu : comparaison impossible"
fi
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
