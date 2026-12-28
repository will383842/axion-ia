#!/usr/bin/env bash
# Les deux espaces de copie, lus depuis le runner avec les secrets R2 de la CI. Lecture seule, journal PUBLIC.
# Placé derrière `scripts/vps/r2-lecture.sh` (`cat … | bash -s`). « inconnu » = contrôle impossible : échec à la fin.
# Variables : R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY.
set -uo pipefail

INCONNUS=0
for espace in "$ESPACE_BASE" axion-ia-backups-immutable; do
  reponse="$(r2_lire "$espace")"
  [ -n "$reponse" ] || INCONNUS=$((INCONNUS + 1))
  echo "Espace $espace, depuis le runner (secrets de la CI) : ${reponse:-inconnu}"
done
echo "$NOTE_ESPACES"

[ "$INCONNUS" -eq 0 ]
