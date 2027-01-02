#!/bin/sh
# Lancé DANS le conteneur worker (depuis /app) par .github/workflows/depot-fonds-supports.yml.
#   sh depot-fonds-conteneur.sh etat <flyers|catalogue|tout>
#   sh depot-fonds-conteneur.sh essai|appliquer <dossier portant manifeste.txt et les fichiers>
# 🔒 La sortie va dans un journal PUBLIC : la sortie brute du script de dépôt (qui peut porter
# l'adresse du stockage dans une erreur) n'est jamais recopiée.
set -u

TSX="${TSX:-node_modules/.bin/tsx}"
SCRIPT="scripts/apporteurs/deposer-document-joint.ts"
SORTIE="$(mktemp)"
trap 'rm -f "${SORTIE:?}"' EXIT

mode="$1"

if [ "$mode" = "etat" ]; then
  case "$2" in
    flyers) motif='flyer-a5' ;;
    catalogue) motif='catalogue-2027' ;;
    tout) motif='flyer-a5|catalogue-2027' ;;
    *) echo "::error::choix inconnu"; exit 1 ;;
  esac
  $TSX "$SCRIPT" >"$SORTIE" 2>/dev/null || { echo "::error::lecture du stockage impossible"; exit 1; }
  grep -E "^(${motif}) " "$SORTIE" | sed -n "s#^[^ ]*  *documents-apporteurs/\([^ ]*\)  *#\1 : #p"
  exit 0
fi

dossier="$2"
[ -s "$dossier/manifeste.txt" ] || { echo "::error::manifeste absent"; exit 1; }

# $1 : « --appliquer » ou rien. Passe tous les fichiers, un par un ; rend 1 si l'un échoue.
passer() {
  option="$1"
  echecs=0
  while read -r id a b c; do
    # `$b`, `$c`, `$option` sans guillemets exprès : vides, ils ne font pas d'argument.
    if [ "$id" = "flyer-a5" ]; then
      nom="$b"
      set -- "$id" "$a" "$dossier/$b" $c $option
    else
      nom="$a"
      set -- "$id" "$dossier/$a" $b $option
    fi
    if $TSX "$SCRIPT" "$@" >"$SORTIE" 2>&1 </dev/null; then
      echo "$nom : OK"
    else
      echecs=$((echecs + 1))
      echo "$nom : ÉCHEC"
      grep -E '^(Refusé|Flyer inconnu|Fichier en place|R2 n)' "$SORTIE" || true
    fi
  done <"$dossier/manifeste.txt"
  [ "$echecs" -eq 0 ]
}

echo "--- Essai à blanc (rien n'est écrit)"
passer "" || { echo "::error::essai refusé : rien n'est déposé"; exit 1; }
[ "$mode" = "appliquer" ] || exit 0

echo "--- Dépôt"
passer "--appliquer" || {
  echo "::error::dépôt incomplet : voir les lignes ÉCHEC ; relancer est sans danger"
  exit 1
}
