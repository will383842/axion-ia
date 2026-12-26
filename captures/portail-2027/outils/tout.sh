#!/usr/bin/env bash
# Toutes les captures, par groupes en parallèle : tout.sh <adresses.json> <dossier images> <dossier des mesures>
cd "$(dirname "$0")" || exit 1
# Tous les passages viennent de la même adresse : on vide les compteurs de débit du Redis LOCAL pendant le passage.
(while true; do redis-cli flushdb > /dev/null; sleep 2; done) & VIDEUR=$!
trap 'kill $VIDEUR' EXIT
ATTENDRE=()
for g in '^(acces|demander|emarger)' '^(presence|enquete|supports|formations|documents)' '^signer' '^mon-espace' '^mon-compte'; do
  node capturer.cjs "$1" "$2" "$3/$(echo "$g" | tr -dc a-z).json" "$g" & ATTENDRE+=($!)
done
wait "${ATTENDRE[@]}"
