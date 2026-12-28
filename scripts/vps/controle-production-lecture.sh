#!/usr/bin/env bash
# Contrôle de la production, STRICTEMENT EN LECTURE. Envoyé au serveur derrière `traefik-lecture.sh` par
# `.github/workflows/controle-production-lecture.yml`. Journal PUBLIC : sept lignes, aucune autre valeur.
# « illisible » veut dire « pas de réponse » : jamais « non » ni « éteint ». Le script sort alors en échec.
# Arguments : <uuid du site> <uuid du worker>.
set -uo pipefail

SITE="${1:?}"
WORKER="${2:?}"
JOURNAL_MIROIR="${RACINE_ESSAI:-}/var/log/documents-mirror.log"
ILLISIBLES=0

dire() { # <libellé> <réponse, vide = illisible>
  if [ -n "$2" ]; then
    echo "$1 : $2"
  else
    echo "$1 : illisible"
    ILLISIBLES=$((ILLISIBLES + 1))
  fi
}

# Conteneur en service d'une application (le plus récent d'abord).
conteneur() {
  docker ps --filter status=running --filter "name=^$1-" --format '{{.Names}}' 2>/dev/null </dev/null | head -n 1
}

# Même hôte et même port que src/server/careers/clamav.ts. `zPING` ne transmet aucun fichier.
PING='const s=require("node:net").connect({host:process.env.CLAMAV_HOST??"axion-clamav",port:Number(process.env.CLAMAV_PORT??3310)});
let r="",f=0;const fin=(v)=>{if(!f){f=1;console.log(v);s.destroy();}};
s.setTimeout(8000,()=>fin("non"));s.on("error",()=>fin("non"));s.on("connect",()=>s.write("zPING\0"));
s.on("data",(d)=>{r+=d;if(r.includes("\0"))fin(r==="PONG\0"?"oui":"non");});s.on("end",()=>fin("non"));'

antivirus() {
  [ -n "$1" ] || return 0
  docker exec "$1" node -e "$PING" 2>/dev/null </dev/null | grep -xE 'oui|non'
}

# Règle du code (qualiopi-formation-crons-worker.ts) : allumé si la valeur vaut exactement « true ».
interrupteur() {
  [ -n "$1" ] || return 0
  # shellcheck disable=SC2016 # la variable se lit dans le conteneur, pas ici
  docker exec "$1" sh -c 'if [ "$CANDIDATS_REPONSES_RECUES_ENABLED" = "true" ]; then echo allumé; else echo éteint; fi' \
    2>/dev/null </dev/null | grep -xE 'allumé|éteint'
}

# Fin de la dernière écriture du journal, qui n'est écrit que par le miroir. Un journal tourné laisse un fichier vide.
miroir() {
  local f
  for f in "$JOURNAL_MIROIR" "$JOURNAL_MIROIR.1"; do
    if [ -s "$f" ]; then
      date -u -r "$f" +%Y-%m-%dT%H:%MZ 2>/dev/null
      return 0
    fi
  done
}

CT_SITE="$(conteneur "$SITE")"
CT_WORKER="$(conteneur "$WORKER")"

dire "Antivirus, depuis le site" "$(antivirus "$CT_SITE")"
dire "Antivirus, depuis le worker" "$(antivirus "$CT_WORKER")"
dire "CANDIDATS_REPONSES_RECUES_ENABLED (worker)" "$(interrupteur "$CT_WORKER")"
dire "Traefik, version" "$(traefik_version)"
dire "Traefik, dossier dynamique surveillé" "$(traefik_surveille)"
dire "Traefik, points d'entrée" "$(traefik_points_entree)"
dire "Miroir des documents, dernier passage" "$(miroir)"

[ "$ILLISIBLES" -eq 0 ]
