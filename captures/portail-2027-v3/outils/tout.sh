#!/usr/bin/env bash
# Toutes les captures, six à la fois : tout.sh <adresses.json> <dossier images> <dossier des mesures> [largeurs]
# VOISINES : le fichier écrit par semer-voisines.ts ; AXE_JS : chemin de axe.min.js.
cd "$(dirname "$0")" || exit 1
mkdir -p "$3"
# Tous les passages viennent de la même adresse : on vide les compteurs de débit du Redis LOCAL pendant le passage.
(while true; do redis-cli flushdb > /dev/null; sleep 2; done) & VIDEUR=$!
trap 'kill $VIDEUR' EXIT
export A="$1" I="$2" M="$3"
for l in ${4:-1440 390 320 360 1024 1280}; do
  for g in '3000 ^signer-devis-[abestv]' '3000 ^signer-(devis-[dnir]|[^d]|deja)' '3000 ^mon-espace' '3000 ^(mon-compte|acces|demander)' '3000 ^(emarger|presence|enquete)' '3000 ^(supports|formations|documents|ressources|mes-ress)' '3000 ^(verifier|questionnaire|rappels)' '3001 .'; do echo "$g $l"; done
done | xargs -P 6 -L 1 bash -c 'RECETTE_PORT=$1 node capturer.cjs "$A" "$I" "$M/$(echo "$1$2$3" | md5sum | cut -c1-8).json" "$2" "$3"' _
