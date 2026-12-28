#!/usr/bin/env bash
# Test de restauration des FICHIERS DÉPOSÉS (CV, documents de console, avis, images) depuis R2.
#
# Copie : `files/daily/…tar.gz.enc`, écrite par `vps/run-files-backup.sh`. Plusieurs Go : elle est lue
# EN FLUX, jamais posée sur le disque. Seul un petit échantillon est extrait, contrôlé puis effacé.
#
# Variables : R2_*, BACKUP_ENCRYPTION_PASSPHRASE.
set -euo pipefail

ICI="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=scripts/backup-lib.sh
source "${ICI}/backup-lib.sh"
# shellcheck source=scripts/restore-drill-lib.sh
source "${ICI}/restore-drill-lib.sh"
for v in R2_ACCESS_KEY_ID R2_SECRET_ACCESS_KEY R2_ENDPOINT R2_BUCKET_NAME \
  BACKUP_ENCRYPTION_PASSPHRASE; do require_var "$v"; done

preparer_travail
trap 'rm -rf "${WORK}"' EXIT

echo "── 1/2 · dernière copie"
derniere_copie "files/daily/" '^axion-ia-files-daily-[0-9]{8}-[0-9]{6}-.*\.tar\.gz\.enc$'
# L'échantillon seul touche le disque : 6 dossiers × 5 fichiers × 20 Mo au plus.
exiger_place $((600 * 1024 * 1024))

echo "── 2/2 · lecture complète en flux et échantillon"
mkdir "${WORK}/echantillon"
RC=0
lire_copie | python3 -I "${ICI}/restore-files-lire-archive.py" "${WORK}/echantillon" "${WORK}/bilan" || RC=$?
# Le verdict du lecteur n'a de sens que si TOUT le tuyau a tenu.
if [ -s "${WORK}/bilan" ]; then
  IFS=$'\t' read -r MOTIF NOMBRE <"${WORK}/bilan"
  [ "${MOTIF}" = ok ] || echec "${MOTIF}" "Contenu refusé (voir les comptes ci-dessus)"
fi
[ "${RC}" -eq 0 ] || copie_illisible
reussite "${NOMBRE}" "Fichiers déposés : ${NOMBRE} fichiers relus en entier, échantillon ouvert"
