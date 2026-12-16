#!/usr/bin/env bash
# P-autonomie-3 — dit si les chemins modifiés par une branche seo-equipe/* sont tous autorisés.
# Entrée : chemins séparés par NUL sur stdin (git diff --name-only --no-renames -z).
# Liste : $LISTE_CHEMINS (défaut : chemins-autorises.txt à côté de ce script).
# Sortie 0 = tout est autorisé ; 1 = au moins un chemin refusé (« refusé : chemin X ») ; 2 = liste illisible
# ou vide, ou entrée vide (fermé par défaut). Aucun code de la branche n'est exécuté : simple comparaison de textes.
set -uo pipefail

LISTE="${LISTE_CHEMINS:-$(dirname "${BASH_SOURCE[0]}")/chemins-autorises.txt}"
refus=()
oks=()
if [ ! -f "$LISTE" ] || [ -L "$LISTE" ]; then echo "refusé : liste des chemins absente"; exit 2; fi
while IFS= read -r ligne || [ -n "$ligne" ]; do
  case "$ligne" in
    "refuser "*) refus+=("${ligne#refuser }") ;;
    "autoriser "*) oks+=("${ligne#autoriser }") ;;
  esac
done < "$LISTE"
if [ "${#refus[@]}" -eq 0 ] || [ "${#oks[@]}" -eq 0 ]; then echo "refusé : liste des chemins vide"; exit 2; fi

nb=0
mauvais=0
while IFS= read -r -d '' chemin; do
  nb=$((nb + 1))
  # Chemin non normalisé (.., /, retour à la ligne) : refusé sans chercher plus loin.
  if [[ "$chemin" == /* || "$chemin" == *..* || "$chemin" == *$'\n'* || "$chemin" == *$'\r'* || -z "$chemin" ]]; then
    echo "refusé : chemin non normalisé"
    mauvais=1
    continue
  fi
  verdict=refuse
  for m in "${oks[@]}"; do
    # shellcheck disable=SC2053 # motif voulu
    [[ "$chemin" == $m ]] && verdict=ok && break
  done
  for m in "${refus[@]}"; do
    # shellcheck disable=SC2053
    [[ "$chemin" == $m ]] && verdict=refuse && break
  done
  if [ "$verdict" != ok ]; then
    echo "refusé : chemin $chemin"
    mauvais=1
  fi
done
if [ "$nb" -eq 0 ]; then echo "refusé : aucun fichier modifié"; exit 2; fi
exit "$mauvais"
