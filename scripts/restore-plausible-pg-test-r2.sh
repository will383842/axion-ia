#!/usr/bin/env bash
# Test de restauration de Plausible Postgres (comptes, sites, objectifs) depuis R2.
#
# Copie : `plausible/pg/daily/…dump.gz.enc`, écrite par `backup-plausible.sh`
# (pg_dump custom → gzip → AES, 100 000 itérations comme tout `backup-lib.sh`).
#
# Variables : R2_*, BACKUP_ENCRYPTION_PASSPHRASE, DRILL_PG_URL (base JETABLE et LOCALE, vide).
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

preparer_travail
trap 'rm -rf "${WORK}"' EXIT

echo "── 1/3 · dernière copie"
derniere_copie "plausible/pg/daily/" '^axion-ia-plausible-pg-daily-[0-9]{8}-[0-9]{6}-.*\.dump\.gz\.enc$'
exiger_place $((DERNIERE_TAILLE * 20))

echo "── 2/3 · déchiffrement et restauration"
lire_copie >"${WORK}/base.dump" || copie_illisible
pg_restore --list "${WORK}/base.dump" >/dev/null 2>&1 ||
  echec copie_illisible "Le fichier déchiffré n'est pas un dump Postgres"
# La base est neuve et l'utilisateur en est maître : la moindre erreur est une vraie erreur.
if ! pg_restore --no-owner --no-acl --dbname="${DRILL_PG_URL}" "${WORK}/base.dump" 2>"${WORK}/pg.err"; then
  echec restauration_en_erreur "pg_restore : $(grep -c 'error:' "${WORK}/pg.err" || true) erreur(s)"
fi

echo "── 3/3 · contenu"
compter() { # <table> → NOMBRE
  NOMBRE="$(psql "${DRILL_PG_URL}" -tAc "SELECT count(*) FROM $1" 2>/dev/null || true)"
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
