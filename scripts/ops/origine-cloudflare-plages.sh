#!/usr/bin/env bash
# Les plages du fichier de règle sont-elles celles que Cloudflare publie aujourd'hui ? Lecture seule.
# Usage : origine-cloudflare-plages.sh <fichier.yaml>
# Écart, liste vide, contenu inattendu ou téléchargement impossible : refus. Journal PUBLIC : un résultat, pas de liste.
set -uo pipefail

FICHIER="${1:?}"

echouer() {
  echo "::error::$1 Rien n'est écrit."
  exit 1
}

telecharger() { # <ips-v4 | ips-v6> <forme d'une ligne> : une plage par ligne
  local liste
  liste="$(curl -fsSL --proto '=https' --max-redirs 3 --retry 2 -m 20 "https://www.cloudflare.com/$1" 2>/dev/null)" || return 1
  liste="$(tr -d '\r' <<<"$liste" | sed '/^[[:space:]]*$/d')"
  [ -n "$liste" ] || return 1
  # Une seule ligne d'une autre forme suffit à rejeter la liste entière.
  if grep -vxE "$2" <<<"$liste" >/dev/null; then return 1; fi
  printf '%s\n' "$liste"
}

V4="$(telecharger ips-v4 '[0-9]{1,3}(\.[0-9]{1,3}){3}/[0-9]{1,2}')" || echouer "liste officielle IPv4 vide ou illisible."
V6="$(telecharger ips-v6 '[0-9a-f:]*:[0-9a-f:]*/[0-9]{1,3}')" || echouer "liste officielle IPv6 vide ou illisible."

# Les réseaux privés ne viennent pas de Cloudflare : la règle les ajoute.
PRIVES='127.0.0.0/8
10.0.0.0/8
172.16.0.0/12
192.168.0.0/16
::1/128
fc00::/7'
# shellcheck disable=SC2016 # des accents graves littéraux, ceux de la règle
REGLE="$(sed '/^[[:space:]]*#/d' "$FICHIER" | grep -oE 'ClientIP\(`[^`]+`\)' | cut -d '`' -f 2 | grep -vxF "$PRIVES" | sort)"

[ "$REGLE" = "$(printf '%s\n%s\n' "$V4" "$V6" | sort)" ] ||
  echouer "les plages de la règle ne sont plus celles que Cloudflare publie : mettre à jour le dépôt d'abord."
echo "Plages : identiques aux listes officielles."
