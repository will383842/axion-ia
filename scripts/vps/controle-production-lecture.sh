#!/usr/bin/env bash
# Contrôle de la production, STRICTEMENT EN LECTURE. Envoyé au serveur derrière `traefik-lecture.sh` et
# `r2-lecture.sh` par `.github/workflows/controle-production-lecture.yml`. Journal PUBLIC : dix lignes et une note.
# « illisible » ou « inconnu » veut dire « pas de réponse » : jamais « non », « éteint » ni 0. Le script sort alors en
# échec, après avoir joué tous les contrôles.
# Arguments : <uuid du site> <uuid du worker>.
set -uo pipefail

SITE="${1:?}"
WORKER="${2:?}"
JOURNAL_MIROIR="${RACINE_ESSAI:-}/var/log/documents-mirror.log"
ILLISIBLES=0

dire() { # <libellé> <réponse, vide = pas de réponse> [mot affiché dans ce cas]
  if [ -n "$2" ]; then
    echo "$1 : $2"
  else
    echo "$1 : ${3:-illisible}"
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

# Les clés que la sauvegarde quotidienne utilise : `run-r2-backup.sh` les lit dans le conteneur du site. On les y
# laisse : la demande part de ce conteneur, avec ses propres variables.
espace_base() {
  [ -n "$1" ] || return 0
  r2_lire "$ESPACE_BASE" docker exec "$1"
}

# Deux nombres, dans une transaction en lecture seule. Même client que les autres workflows : l'adresse de la base
# reste dans le conteneur, et tout message d'erreur est jeté (il pourrait la contenir).
# shellcheck disable=SC2016 # du JavaScript : rien à développer ici
SONDE_BASE='const {PrismaClient}=require("/app/prisma/generated/client");setTimeout(()=>process.exit(1),25000);
new PrismaClient({log:[]}).$transaction(async(t)=>{await t.$executeRawUnsafe("SET TRANSACTION READ ONLY");
await t.$executeRawUnsafe("SET LOCAL statement_timeout = 5000");
return t.$queryRawUnsafe("SELECT (SELECT count(*)::int FROM training_sessions WHERE est_test_interne) AS sessions, "+
"(SELECT count(*)::int FROM enrollments i JOIN training_sessions s ON s.id = i.session_id "+
"WHERE i.est_test_interne AND NOT s.est_test_interne) AS inscriptions");},{maxWait:5000,timeout:15000})
.then(([r])=>{console.log(r.sessions+" "+r.inscriptions);process.exit(0);},()=>process.exit(1));'

tests_internes() {
  [ -n "$1" ] || return 0
  docker exec "$1" node -e "$SONDE_BASE" 2>/dev/null </dev/null | grep -xE '[0-9]+ [0-9]+'
}

CT_SITE="$(conteneur "$SITE")"
CT_WORKER="$(conteneur "$WORKER")"

dire "Antivirus, depuis le site" "$(antivirus "$CT_SITE")"
dire "Antivirus, depuis le worker" "$(antivirus "$CT_WORKER")"
dire "CANDIDATS_REPONSES_RECUES_ENABLED (worker)" "$(interrupteur "$CT_WORKER")"
dire "Traefik, version" "$(traefik_version | sed 's/\..*/.x/')"
dire "Traefik, dossier dynamique surveillé" "$(traefik_surveille)"
dire "Traefik, points d'entrée" "$(traefik_points_entree)"
dire "Miroir des documents, dernier passage" "$(miroir)"
dire "Espace $ESPACE_BASE, depuis le serveur (clés de la sauvegarde quotidienne)" "$(espace_base "$CT_SITE")" inconnu
NOMBRES="$(tests_internes "$CT_SITE")"
dire "Sessions de test interne" "${NOMBRES% *}" inconnu
dire "Inscriptions de test interne dont la session ne l'est pas" "${NOMBRES#* }" inconnu
echo "$NOTE_ESPACES"

[ "$ILLISIBLES" -eq 0 ]
