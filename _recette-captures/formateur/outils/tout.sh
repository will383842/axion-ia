#!/usr/bin/env bash
# Toutes les captures, par groupes en parallèle : tout.sh <adresses.json> <dossier> <dossier des mesures>
cd "$(dirname "$0")" || exit 1
# Tous les passages viennent de la même adresse : on vide les compteurs de débit du Redis LOCAL pendant le passage.
(for _ in $(seq 60); do redis-cli flushdb > /dev/null; sleep 3; done) & VIDEUR=$!
ATTENDRE=()
for g in '^mission-0[1-4]' '^mission-0[5-9]' '^session-0[1-3]' '^session-0[4-7]' '^seance' '^questionnaire' '^rappels' '^annuler' '^reporter'; do
  node capturer.cjs "$1" "$2" "$3/$(echo "$g" | tr -dc a-z0-9).json" "$g" & ATTENDRE+=($!)
done
wait "${ATTENDRE[@]}"
kill "$VIDEUR"
