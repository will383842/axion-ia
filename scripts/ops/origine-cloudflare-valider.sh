#!/usr/bin/env bash
# Joue le fichier de règle dans un VRAI Traefik, sur cette machine, avant toute écriture sur le serveur.
# Usage : origine-cloudflare-valider.sh <binaire traefik> <fichier.yaml>
# Demande le droit d'ajouter des adresses à l'interface locale (root ou sudo) ; elles sont retirées à la fin.
# 203.0.113.0/24 et 2001:db8::/32 sont des plages réservées à la documentation.
set -uo pipefail

TRAEFIK="${1:?}"
FICHIER="${2:?}"
CIBLE=coolify.axion-ia.com
HTTPS=18443
HTTP=18080
SUDO=""
[ "$(id -u)" -eq 0 ] || SUDO="sudo -n"
T="$(mktemp -d)"
PID=""
POSEES=()

# shellcheck disable=SC2329 # appelée par le trap
nettoyer() {
  [ -z "$PID" ] || kill "$PID" 2>/dev/null
  local a
  for a in ${POSEES[@]+"${POSEES[@]}"}; do $SUDO ip addr del "$a" dev lo 2>/dev/null; done
  rm -rf -- "$T"
}
trap nettoyer EXIT

mkdir "$T/dynamique"
cp -- "$FICHIER" "$T/dynamique/origine-cloudflare.yaml"
# Ce qui existe déjà en face : une route ordinaire par domaine, qui répond 200.
cat >"$T/dynamique/existant.yaml" <<EOF
http:
  routers:
    existant: { rule: "Host(\`$CIBLE\`) || Host(\`autre.test\`)", entryPoints: [https], priority: 110, service: ping@internal, tls: {} }
    existant-80: { rule: "Host(\`$CIBLE\`)", entryPoints: [http], service: ping@internal }
EOF

"$TRAEFIK" "--entrypoints.http.address=:$HTTP" "--entrypoints.https.address=:$HTTPS" \
  "--providers.file.directory=$T/dynamique" --ping=true --ping.manualrouting=true \
  --global.checknewversion=false --global.sendanonymoususage=false --log.level=ERROR --log.format=json >"$T/journal" 2>&1 &
PID=$!

code() { # <port> <hôte> <adresse d'origine>
  local schema=https adresse="$3"
  [ "$1" = "$HTTP" ] && schema=http
  case "$adresse" in *:*) adresse="[$adresse]" ;; esac
  curl -sk --noproxy '*' -m 5 -o /dev/null -w '%{http_code}' --interface "$3" \
    --connect-to "$2:$1:$adresse:$1" "$schema://$2:$1/"
}

for _ in $(seq 40); do
  [ "$(code "$HTTPS" autre.test 127.0.0.1)" = 200 ] && break
  kill -0 "$PID" 2>/dev/null || break
  sleep 0.5
done

ROUGE=0
verifier() { # <attendu> <port> <hôte> <origine> <libellé>
  local r
  r="$(code "$2" "$3" "$4")"
  if [ "$r" = "$1" ]; then
    echo "ok : $5"
  else
    echo "::error::règle refusée : $5 (attendu $1, obtenu $r)"
    ROUGE=1
  fi
}

for a in 203.0.113.5/32 104.16.0.5/32 131.0.75.250/32 10.99.0.5/32 2001:db8::5/128 2606:4700::5/128; do
  case "$a" in
    *:*) $SUDO ip addr add "$a" dev lo nodad 2>/dev/null || { echo "IPv6, essai local : non vérifié (absent de cette machine)."; continue; } ;;
    *) $SUDO ip addr add "$a" dev lo || { echo "::error::adresse d'essai impossible à poser."; exit 1; } ;;
  esac
  POSEES+=("$a")
done

verifier 200 "$HTTPS" autre.test 203.0.113.5 "autre domaine : inchangé"
verifier 403 "$HTTPS" "$CIBLE" 203.0.113.5 "adresse quelconque : 403"
verifier 200 "$HTTPS" "$CIBLE" 104.16.0.5 "relais Cloudflare : inchangé"
verifier 200 "$HTTPS" "$CIBLE" 131.0.75.250 "relais Cloudflare, fin de plage : inchangé"
verifier 200 "$HTTPS" "$CIBLE" 10.99.0.5 "réseau privé : inchangé"
verifier 200 "$HTTPS" "$CIBLE" 127.0.0.1 "machine elle-même : inchangé"
verifier 200 "$HTTP" "$CIBLE" 203.0.113.5 "port 80 : inchangé"
case " ${POSEES[*]} " in *" 2001:db8::5/128 "*) verifier 403 "$HTTPS" "$CIBLE" 2001:db8::5 "adresse IPv6 quelconque : 403" ;; esac
case " ${POSEES[*]} " in *" 2606:4700::5/128 "*) verifier 200 "$HTTPS" "$CIBLE" 2606:4700::5 "relais Cloudflare IPv6 : inchangé" ;; esac

if grep -qE '"level":"(error|fatal)"' "$T/journal"; then
  echo "::error::Traefik signale une erreur en lisant le fichier."
  grep -E '"level":"(error|fatal)"' "$T/journal" | head -n 5
  ROUGE=1
fi
exit "$ROUGE"
