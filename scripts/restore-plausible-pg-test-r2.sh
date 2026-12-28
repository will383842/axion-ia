#!/usr/bin/env bash
# Test de restauration de Plausible Postgres (comptes, sites, objectifs) depuis R2.
#
# Copie : `plausible/pg/daily/…dump.gz.enc`, écrite par `backup-plausible.sh`
# (pg_dump custom → gzip → AES, 100 000 itérations comme tout `backup-lib.sh`).
#
# `pg_restore` et `psql` viennent de l'image de Plausible, jamais de la machine de test : un `pg_restore`
# 17 ou plus récent envoie `SET transaction_timeout`, inconnu d'un serveur 16 (échec du 2026-12-28, sur
# une copie saine).
#
# Pas de nombre de lignes attendu ici : `pg_dump` lit tout dans une seule transaction, et un dump coupé est
# refusé par `pg_restore`.
#
# Variables : R2_*, BACKUP_ENCRYPTION_PASSPHRASE, DRILL_PG_URL (base JETABLE et LOCALE, vide).
# Demande docker.
set -euo pipefail

ICI="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=scripts/backup-lib.sh
source "${ICI}/backup-lib.sh"
# shellcheck source=scripts/restore-drill-lib.sh
source "${ICI}/restore-drill-lib.sh"
for v in R2_ACCESS_KEY_ID R2_SECRET_ACCESS_KEY R2_ENDPOINT R2_BUCKET_NAME \
  BACKUP_ENCRYPTION_PASSPHRASE DRILL_PG_URL; do require_var "$v"; done

[[ "${DRILL_PG_URL}" =~ ^postgresql://[^@/]*@(localhost|127\.0\.0\.1)(:[0-9]+)?/[a-z_]+$ ]] ||
  echec base_non_jetable "La base cible doit être une base locale jetable"

# Même version que `infra/plausible/docker-compose.yml` (vérifié par un test).
IMAGE="${DRILL_PG_IMAGE:-mirror.gcr.io/library/postgres:16-alpine}"
outil() { docker run --rm -i --network host -v "${WORK}:/w:ro" "${IMAGE}" "$@"; }

# cause_postgres : « code SQL 23505, INDEX … ». Avec `VERBOSITY=sqlstate`, psql n'écrit que le numéro de
# ligne et le code ; l'objet est le dernier annoncé par pg_restore avant cette ligne.
cause_postgres() {
  local ligne code type nom
  read -r ligne code < <(sed -nE 's/^psql:[^:]*:([0-9]+): (ERROR|FATAL):  ([0-9A-Z]{5})$/\1 \3/p' "${WORK}/pg.err" | head -1) || true
  [ -n "${code:-}" ] || { echo "sans code SQL"; return 0; }
  IFS=$'\t' read -r type nom < <(head -n "${ligne}" "${WORK}/base.sql" |
    sed -nE 's/^-- (Data for )?Name: ([^;]*); Type: ([A-Z ]+); Schema: .*/\3\t\2/p' | tail -1) || true
  if [ -z "${type:-}" ]; then
    echo "code SQL ${code}, réglages de session en tête du dump"
  else
    # « sites sites_pkey » : la table d'abord, puis la contrainte.
    echo "code SQL ${code}, $(objet_public "${type}" "${nom%% *}")"
  fi
}

preparer_travail
trap 'rm -rf "${WORK}"' EXIT

echo "── 1/3 · dernière copie"
derniere_copie "plausible/pg/daily/" '^axion-ia-plausible-pg-daily-[0-9]{8}-[0-9]{6}-.*\.dump\.gz\.enc$'
exiger_place $((DERNIERE_TAILLE * 20))

echo "── 2/3 · déchiffrement et restauration"
lire_copie >"${WORK}/base.dump" || copie_illisible
outil pg_restore --list /w/base.dump >/dev/null 2>&1 ||
  echec copie_illisible "Le fichier déchiffré n'est pas un dump Postgres"
outil pg_restore --no-owner --no-acl -f - /w/base.dump >"${WORK}/base.sql" 2>/dev/null ||
  echec copie_illisible "Le dump est coupé ou abîmé"
# La base est neuve et l'utilisateur en est maître : la moindre erreur est une vraie erreur.
outil psql -X -q -v VERBOSITY=sqlstate -v ON_ERROR_STOP=1 -f /w/base.sql "${DRILL_PG_URL}" \
  >/dev/null 2>"${WORK}/pg.err" ||
  echec restauration_en_erreur "Restauration refusée : $(cause_postgres)"

echo "── 3/3 · contenu"
compter() { # <table> → NOMBRE
  NOMBRE="$(outil psql "${DRILL_PG_URL}" -tAc "SELECT count(*) FROM $1" 2>/dev/null || true)"
  [[ "${NOMBRE}" =~ ^[0-9]+$ ]] || echec table_absente "Table attendue absente ou illisible"
  echo "   $1 : ${NOMBRE}"
}
compter users
UTILISATEURS="${NOMBRE}"
compter sites
SITES="${NOMBRE}"
{ [ "${SITES}" -ge 1 ] && [ "${UTILISATEURS}" -ge 1 ]; } ||
  echec copie_vide "Base restaurée mais vide : aucun site ou aucun utilisateur"
reussite "${SITES}" "Plausible Postgres se restaure : ${SITES} site(s)"
