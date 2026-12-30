#!/usr/bin/env bash
# Contrôle d'avant et d'après la pose de la règle « origine Cloudflare », depuis le runner. Lecture seule.
# Journal PUBLIC : ni nom de domaine, ni adresse, ni code de réponse. Les relevés restent dans <dossier>.
#
#   repos  <dossier>   aucun déploiement en cours ni en file ; refuse dans le doute
#   avant  <dossier>   relève l'état de référence ; refuse s'il ne permet pas de juger
#   apres  <dossier>   la règle agit ET tout le reste répond comme avant
#   retour <dossier>   tout répond comme avant (après un retrait)
#
# Une absence de réponse (000) n'est jamais « inchangé » : refus avant, échec après. Seule exception, dite telle
# quelle : l'IPv6, que le runner n'a pas toujours ; sans réponse, le résultat est « non vérifié ».
#
# Une adresse que Coolify crée seul (identifiant.adresse.sslip.io) et muette avant la pose est celle d'un conteneur
# sans page web : elle est écartée (<dossier>/ecartes), seul son nombre est dit.
# <dossier>/hotes : domaines publiés par le proxy. <dossier>/serveur : lanceur du script du serveur.
# Variables : HOTE, COOLIFY_URL, COOLIFY_API_TOKEN.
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
en_direct_v6() { appel -k --connect-to "$1:443:[$2]:443" "https://$1${3:-/}"; } # <domaine> <adresse> <chemin>
# « code oui|non » : oui si la réponse est une redirection vers HTTPS.
en_direct_80() {
  local r
  r="$(curl -sS -m 12 -o /dev/null -w '%{http_code} %{redirect_url}' --connect-to "$1:80:$HOTE:80" "http://$1$2" 2>/dev/null)"
  case "$r" in
    30[1278]" https://"*) echo "${r%% *} oui" ;;
    *) echo "${r%% *} non" ;;
  esac
}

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
# Tableau JSON vide, rien d'autre : une réponse muette ou d'une autre forme vaut « occupé ».
au_repos() {
  local r
  r="$(printf 'Authorization: Bearer %s' "$COOLIFY_API_TOKEN" |
    curl -fsS -m 15 -H @- "https://$CIBLE/api/v1/deployments" 2>/dev/null)" || return 1
  [ "$(jq -r 'if type == "array" then length else "illisible" end' <<<"$r" 2>/dev/null)" = 0 ]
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
    for h in / /app /terminal/ws; do echo "port80 $h $(en_direct_80 "$CIBLE" "$h")"; done
  } >"$1"
  while read -r h; do
    un_domaine "$h" &
    while [ "$(jobs -rp | wc -l)" -ge 8 ]; do wait -n; done
  done < <(autres) >"$1.autres"
  wait
  sort "$1.autres" >>"$1"
}
# Nombre de lignes où au moins un code manque ou vaut 000.
sans_reponse() { grep -cE ' (000)?( |$)' "$1"; }
port80_redirige() { [ "$(grep -cE '^port80 .* oui$' "$1")" -eq 3 ]; }

# IPv6 du serveur, vue du runner et du serveur lui-même : lignes « origine adresse code ». Jamais affichées.
relever_v6() { # <fichier>
  local a c r
  : >"$1"
  "$D/serveur" ipv6 >"$1.brut" 2>/dev/null </dev/null || return 0
  while read -r a c; do
    [[ "$a" =~ ^[23][0-9a-f:]+$ ]] || continue
    r="$(en_direct_v6 "$CIBLE" "$a" /login)"
    r="${r%% *}"
    echo "serveur $a ${c:-000}"
    echo "runner $a ${r:-000}"
  done <"$1.brut" >>"$1"
}
# Une réponse obtenue avant la pose et perdue ensuite.
v6_perdue() {
  local o a c
  while read -r o a c; do
    [ "$c" = 000 ] || grep -E "^$o $a [1-5][0-9]{2}\$" "$D/v6.apres" >/dev/null || return 0
  done <"$D/v6.avant"
  return 1
}
bilan_v6() { # <fichier> <mots si tout a répondu>
  local o nom mots
  for o in runner serveur; do
    nom="le runner"
    [ "$o" = runner ] || nom="le serveur lui-même"
    mots="non vérifié"
    if grep "^$o " "$1" >/dev/null && ! grep "^$o .* 000\$" "$1" >/dev/null; then mots="$2"; fi
    echo "IPv6, depuis $nom : $mots."
  done
}
autres() {
  grep -vxF "$CIBLE" "$D/hotes" | grep -xE '[a-z0-9-]+(\.[a-z0-9-]+)+' |
    { if [ -s "$D/ecartes" ]; then grep -vxFf "$D/ecartes"; else cat; fi; }
}
# Parmi les lignes du relevé, les adresses automatiques de Coolify sans réponse.
AUTO='^[a-z0-9]{20,32}\.([0-9]{1,3}[.-]){3}[0-9]{1,3}\.sslip\.io'
automatiques_muettes() { grep -E "$AUTO .*\b000\b" "$1" | cut -d' ' -f1; }

if [ -z "${HOTE:-}" ] || [ -z "${COOLIFY_API_TOKEN:-}" ]; then echouer "HOTE ou COOLIFY_API_TOKEN absent."; fi
# Le jeton ne part que vers le domaine contrôlé.
[ "${COOLIFY_URL%/}" = "https://$CIBLE" ] || echouer "COOLIFY_URL ne désigne pas le domaine contrôlé."

case "$ACTION" in
  repos)
    au_repos || echouer "un déploiement est en cours ou en file, ou la réponse est illisible : rien n'est écrit."
    echo "Aucun déploiement en cours."
    ;;

  avant)
    autres | grep -xF "$TEMOIN_SITE" >/dev/null || echouer "liste des domaines incomplète : contrôle impossible."
    api_ok || echouer "accès par Cloudflare non vérifiable avant la pose : rien n'est écrit."
    au_repos || echouer "un déploiement est en cours ou en file, ou la réponse est illisible : rien n'est écrit."
    for _ in 1 2 3; do
      relever "$D/avant"
      [ "$(sans_reponse "$D/avant")" -ne 0 ] || break
      sleep "$PAUSE"
    done
    # Après les essais : les mêmes adresses resteront écartées « après » et au retour.
    automatiques_muettes "$D/avant" >"$D/ecartes"
    if [ -s "$D/ecartes" ]; then
      awk 'NR == FNR { e[$1]; next } !($1 in e)' "$D/ecartes" "$D/avant" >"$D/avant.tri"
      mv "$D/avant.tri" "$D/avant"
      echo "$(wc -l <"$D/ecartes") adresse(s) automatique(s) sans réponse, écartée(s)."
    fi
    [ "$(sans_reponse "$D/avant")" -eq 0 ] ||
      echouer "$(sans_reponse "$D/avant") contrôle(s) sans réponse avant la pose : rien n'est écrit."
    port80_redirige "$D/avant" || echouer "le port 80 ne redirige pas toujours vers HTTPS : rien n'est écrit."
    # Au moins le site doit répondre des deux façons, sinon la comparaison ne prouverait rien.
    grep -qE "^$TEMOIN_SITE [123][0-9]{2} [123][0-9]{2}\$" "$D/avant" ||
      echouer "le site ne répond pas avant la pose : contrôle impossible."
    relever_v6 "$D/v6.avant"
    echo "État de référence relevé : $(autres | wc -l) autre(s) domaine(s)."
    bilan_v6 "$D/v6.avant" "répond"
    ;;

  apres | retour)
    if [ ! -s "$D/avant" ] || [ ! -f "$D/v6.avant" ]; then echouer "état de référence absent."; fi
    manque=""
    for _ in $(seq "$ESSAIS"); do
      sleep "$PAUSE"
      manque=""
      if [ "$ACTION" = apres ] && ! refuse_en_direct; then manque="la règle n'agit pas"; continue; fi
      if ! api_ok; then manque="l'accès par Cloudflare ne répond plus comme avant"; continue; fi
      relever "$D/apres"
      relever_v6 "$D/v6.apres"
      if [ "$(sans_reponse "$D/apres")" -ne 0 ]; then
        manque="$(sans_reponse "$D/apres") contrôle(s) sans réponse"
      elif ! cmp -s <(head -n 4 "$D/avant") <(head -n 4 "$D/apres"); then
        manque="la page par Cloudflare ou le port 80 a changé"
      elif ! cmp -s "$D/avant" "$D/apres"; then
        manque="$(comm -13 <(sort "$D/avant") <(sort "$D/apres") | wc -l) autre(s) domaine(s) répondent autrement"
      elif v6_perdue; then
        manque="l'IPv6 ne répond plus"
      elif [ "$ACTION" = apres ] && grep -vE ' (403|000)$' "$D/v6.apres" >/dev/null; then
        manque="la règle n'agit pas en IPv6"
      elif [ "$ACTION" = retour ] && ! cmp -s "$D/v6.avant" "$D/v6.apres"; then
        manque="l'IPv6 répond autrement"
      fi
      [ -n "$manque" ] || break
    done
    [ -z "$manque" ] || echouer "contrôle en échec : $manque."
    if [ "$ACTION" = apres ]; then
      echo "Règle active en IPv4."
      bilan_v6 "$D/v6.apres" "refusé, comme attendu"
    else
      bilan_v6 "$D/v6.apres" "comme avant"
    fi
    echo "Accès par Cloudflare, port 80 et autres domaines : inchangés."
    ;;

  *) echouer "action inconnue." ;;
esac
