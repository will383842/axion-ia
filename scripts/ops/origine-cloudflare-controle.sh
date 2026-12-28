#!/usr/bin/env bash
# Contrôle d'avant et d'après la pose de la règle « origine Cloudflare », depuis le runner. Lecture seule.
# Journal PUBLIC : ni nom de domaine, ni adresse, ni code de réponse. Les relevés restent dans <dossier>.
#
#   avant  <dossier>   relève l'état de référence ; refuse s'il ne permet pas de juger
#   apres  <dossier>   la règle agit ET tout le reste répond comme avant
#   retour <dossier>   tout répond comme avant (après un retrait)
#
# <dossier>/hotes : domaines publiés par le proxy. Variables : HOTE, COOLIFY_URL, COOLIFY_API_TOKEN.
set -uo pipefail

ACTION="${1:?}"
D="${2:?}"
CIBLE=coolify.axion-ia.com
TEMOIN_SITE=axion-ia.com
PAUSE="${PAUSE:-6}"
ESSAIS=5

echouer() {
  echo "::error::$1"
  exit 1
}

# « code relais » : relais non vide si Cloudflare a servi la réponse.
appel() { curl -sS -m 12 -o /dev/null -w '%{http_code} %header{cf-ray}' "$@" 2>/dev/null; }
par_cloudflare() { appel "https://$1${2:-/}"; }
# -k : certains domaines servent un certificat que seul Cloudflare accepte ; seul le code compte ici.
en_direct() { appel -k --connect-to "$1:443:$HOTE:443" "https://$1${2:-/}"; }
en_direct_80() { appel --connect-to "$1:80:$HOTE:80" "http://$1/"; }

# Par le relais jusqu'à l'application : une page servie par Cloudflare seul ne prouverait rien.
api() {
  printf 'Authorization: Bearer %s' "$COOLIFY_API_TOKEN" |
    appel -H @- "https://$CIBLE/api/v1/version"
}
api_ok() {
  local r
  r="$(api)"
  [ "${r%% *}" = 200 ] && [ -n "${r#* }" ]
}
refuse_en_direct() {
  local r
  r="$(en_direct "$CIBLE" /login)"
  [ "${r%% *}" = 403 ]
}

un_domaine() { # <domaine> : une ligne « domaine code-cloudflare code-direct »
  local a b
  a="$(par_cloudflare "$1")"
  b="$(en_direct "$1")"
  echo "$1 ${a%% *} ${b%% *}"
}

relever() { # <fichier>
  local h r
  {
    r="$(par_cloudflare "$CIBLE" /login)"
    echo "page ${r%% *}"
    r="$(en_direct_80 "$CIBLE")"
    echo "port80 ${r%% *}"
  } >"$1"
  while read -r h; do
    un_domaine "$h" &
    while [ "$(jobs -rp | wc -l)" -ge 8 ]; do wait -n; done
  done < <(autres) >"$1.autres"
  wait
  sort "$1.autres" >>"$1"
}
autres() { grep -vxF "$CIBLE" "$D/hotes" | grep -xE '[a-z0-9-]+(\.[a-z0-9-]+)+'; }

[ -n "${HOTE:-}" ] && [ -n "${COOLIFY_API_TOKEN:-}" ] || echouer "HOTE ou COOLIFY_API_TOKEN absent."
# Le jeton ne part que vers le domaine contrôlé.
[ "${COOLIFY_URL%/}" = "https://$CIBLE" ] || echouer "COOLIFY_URL ne désigne pas le domaine contrôlé."

case "$ACTION" in
  avant)
    autres | grep -xF "$TEMOIN_SITE" >/dev/null || echouer "liste des domaines incomplète : contrôle impossible."
    api_ok || echouer "accès par Cloudflare non vérifiable avant la pose : rien n'est écrit."
    relever "$D/avant"
    # Au moins le site doit répondre des deux façons, sinon la comparaison ne prouverait rien.
    grep -qE "^$TEMOIN_SITE [123][0-9]{2} [123][0-9]{2}\$" "$D/avant" ||
      echouer "le site ne répond pas avant la pose : contrôle impossible."
    echo "État de référence relevé : $(autres | wc -l) autre(s) domaine(s)."
    ;;

  apres | retour)
    [ -s "$D/avant" ] || echouer "état de référence absent."
    manque=""
    for _ in $(seq "$ESSAIS"); do
      sleep "$PAUSE"
      manque=""
      if [ "$ACTION" = apres ] && ! refuse_en_direct; then manque="la règle n'agit pas"; continue; fi
      if ! api_ok; then manque="l'accès par Cloudflare ne répond plus comme avant"; continue; fi
      relever "$D/apres"
      if ! cmp -s <(head -n 2 "$D/avant") <(head -n 2 "$D/apres"); then
        manque="la page par Cloudflare ou le port 80 a changé"
      elif ! cmp -s "$D/avant" "$D/apres"; then
        manque="$(comm -13 <(sort "$D/avant") <(sort "$D/apres") | wc -l) autre(s) domaine(s) répondent autrement"
      fi
      [ -n "$manque" ] || break
    done
    [ -z "$manque" ] || echouer "contrôle en échec : $manque."
    [ "$ACTION" = retour ] || echo "Règle active."
    echo "Accès par Cloudflare, port 80 et autres domaines : inchangés."
    ;;

  *) echouer "action inconnue." ;;
esac
