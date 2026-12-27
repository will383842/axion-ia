#!/usr/bin/env bash
# tout.sh <largeurs> [filtre de groupe]
cd /home/user/rec/run; source /home/user/rec/env.sh; mkdir -p img mes
export VOISINES=$PWD/voisines.json EQUIPE=$PWD/equipe.json AXE_JS=/home/user/axion-ia/node_modules/.pnpm/axe-core@4.13.0/node_modules/axe-core/axe.min.js NODE_PATH=/home/user/axion-ia/node_modules:$(npm root -g)
(while true; do redis-cli flushdb >/dev/null; sleep 2; done) & V=$!; trap 'kill $V' EXIT
for l in $1; do for g in '3000 ^signer-devis-[abestv]' '3000 ^signer-(devis-[dnir]|[^d]|deja)' '3000 ^mon-espace' '3000 ^(mon-compte|acces|demander)' '3000 ^(emarger|presence|enquete)' '3000 ^(supports|formations|documents|ressources|mes-ress)' '3000 ^(verifier|questionnaire|rappels)' '3000 ^equipe' '3000 ^ville-[af]' '3000 ^ville-[^af]' '3001 .'; do echo "$g $l"; done; done | grep -E "${2:-.}" | xargs -P 5 -L 1 bash -c 'RECETTE_PORT=$1 node cap.cjs adresses.json img "mes/$(echo "$1$2$3" | md5sum | cut -c1-8).json" "$2" "$3"' _
