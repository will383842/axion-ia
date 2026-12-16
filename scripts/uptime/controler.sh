#!/usr/bin/env bash
# Contrôle externe de disponibilité (fiche P-obs-10). Lancé par
# .github/workflows/uptime-external.yml ; testable hors ligne via UPTIME_FIXTURES.
#
# Liste FIXE de pages, choisies parce qu'elles sont ÉDITORIALES et DURABLES
# (hub connaissances, FAQ, hub de la galerie, page service × ville
# « formations à Lyon ») : on ne sonde pas un article de blog ou une actualité
# qui peut être dépublié. Si l'une de ces pages disparaît volontairement, la
# changer ICI (une ligne) — pas ailleurs.
#
# Règle : une URL n'alerte qu'après UPTIME_SEUIL (2) échecs DE SUITE sur elle.
# Le message Telegram ne contient que le chemin et le code HTTP.
# Envoi : si l'envoi échoue, rien n'est marqué et il est retenté au passage suivant
# tant que l'échec dure ; l'indicateur $ETAT/<clé>.alerte n'est posé qu'après un
# envoi réussi. Au retour au vert : message « <chemin> OK », puis indicateur effacé.
# Sortie : toujours 0 (le workflow reste vert, comme son en-tête) ; un échec
# au-delà du seuil s'écrit en annotation ::error::.
#
# Env : UPTIME_BASE (défaut https://axion-ia.com), UPTIME_ETAT (dossier d'état),
# UPTIME_SEUIL, UPTIME_TIMEOUT, UPTIME_ENVOI (commande d'envoi, reçoit le texte
# en $1 ; défaut = Telegram si les secrets existent), UPTIME_FIXTURES (tests).
set -uo pipefail

BASE="${UPTIME_BASE:-https://axion-ia.com}"
ETAT="${UPTIME_ETAT:-state/uptime}"
SEUIL="${UPTIME_SEUIL:-2}"
DELAI="${UPTIME_TIMEOUT:-20}"
FIX="${UPTIME_FIXTURES:-}"
mkdir -p "$ETAT"

# clé | chemin | règle (ok = 2xx ; contient:X ; nonvide)
LISTE=(
  "accueil|/fr|ok"
  "connaissances|/fr/connaissances|ok"
  "faq|/fr/faq/agent-ia-definition|ok"
  # TODO : /fr/galerie/<fiche> n'a pas pu être vérifiée par GET depuis la routine
  # (réseau sortant bloqué) ; le hub est dans le plan du site. Remplacer par une
  # fiche du plan du site qui répond 200 (une ligne).
  "galerie|/fr/galerie|ok"
  "service-ville|/fr/formations/par-ville/lyon|ok"
  "robots|/robots.txt|contient:Sitemap:"
  "sitemap-index|/sitemap-index.xml|contient:<sitemapindex"
  "llms|/llms.txt|nonvide"
  "healthz|/api/healthz|ok"
)

# Renvoie 0 seulement si l'envoi a réussi.
envoyer() {
  if [ -n "${UPTIME_ENVOI:-}" ]; then "$UPTIME_ENVOI" "$1"; return; fi
  if [ -n "${TELEGRAM_BOT_TOKEN:-}" ] && [ -n "${TELEGRAM_CHAT_ID:-}" ]; then
    curl -fsS -X POST "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage" \
      -d "chat_id=${TELEGRAM_CHAT_ID}" --data-urlencode "text=$1" >/dev/null
  else
    echo "::warning::Secrets Telegram absents — alerte non envoyée."
    return 1
  fi
}

# récupérer CLE URL [sans-suivi] → écrit code, corps ($CORPS), en-tête Location ($LOC)
recuperer() {
  local cle="$1" url="$2"
  CORPS="$(mktemp)"; LOC=""
  if [ -n "$FIX" ]; then
    CODE="$(cat "$FIX/$cle.code" 2>/dev/null || echo 000)"
    cat "$FIX/$cle.body" >"$CORPS" 2>/dev/null || : >"$CORPS"
    LOC="$(cat "$FIX/$cle.location" 2>/dev/null || true)"
    return
  fi
  local ent; ent="$(mktemp)"
  CODE="$(curl -sS -o "$CORPS" -D "$ent" -m "$DELAI" -w '%{http_code}' "$url" 2>/dev/null || echo 000)"
  LOC="$(awk 'tolower($1)=="location:"{print $2}' "$ent" | tr -d '\r' | tail -1)"
  rm -f "$ent"
}

# Résultat d'une sonde : "OK" ou "KO <code>" sur stdout.
juger() {
  local regle="$1"
  case "$CODE" in 2??) ;; *) echo "KO $CODE"; return;; esac
  case "$regle" in
    ok) echo OK ;;
    nonvide) [ -s "$CORPS" ] && echo OK || echo "KO $CODE" ;;
    contient:*) grep -qF -- "${regle#contient:}" "$CORPS" && echo OK || echo "KO $CODE" ;;
  esac
}

suivre() { # CLE CHEMIN RESULTAT
  local cle="$1" chemin="$2" res="$3" f="$ETAT/$1.fails" ind="$ETAT/$1.alerte" n
  n="$(cat "$f" 2>/dev/null || echo 0)"
  if [ "${res%% *}" = "OK" ]; then
    echo 0 >"$f"
    # Retour au vert : prévenir seulement si une alerte était partie ; l'indicateur
    # n'est effacé que si ce message part (sinon on réessaie au passage suivant).
    if [ -f "$ind" ] && envoyer "${chemin} OK"; then rm -f "$ind"; fi
    return
  fi
  n=$((n + 1)); echo "$n" >"$f"
  echo "::warning::${chemin} ${res#KO } (échec ${n}/${SEUIL})"
  if [ "$n" -ge "$SEUIL" ]; then
    echo "::error::${chemin} ${res#KO } (${n} échecs de suite)"
    if [ ! -f "$ind" ] && envoyer "${chemin} ${res#KO }"; then : >"$ind"; fi
  fi
}

for ligne in "${LISTE[@]}"; do
  IFS='|' read -r cle chemin regle <<<"$ligne"
  recuperer "$cle" "${BASE}${chemin}"
  res="$(juger "$regle")"; rm -f "$CORPS"
  suivre "$cle" "$chemin" "$res"
done

# http://www → https://axion-ia.com/fr. Aujourd'hui DEUX sauts (www → https://www → apex) ;
# on en accepte au plus deux, destination finale = ${BASE}/fr. OBJECTIF : UN SEUL saut
# (resserrer la règle ici quand la redirection sera corrigée côté Cloudflare).
HOTE="${BASE#https://}"
cible="http://www.${HOTE}/fr"; res="KO 000"
for saut in 0 1 2; do
  cle=www; [ "$saut" -gt 0 ] && cle="www-$((saut + 1))"
  recuperer "$cle" "$cible"
  code="$CODE"; loc="$LOC"; rm -f "$CORPS"
  case "$code" in
    2??) # destination atteinte : elle doit être la bonne
      if [ "$cible" = "${BASE}/fr" ]; then res=OK; else res="KO $code"; fi
      break ;;
    301|302|307|308)
      res="KO $code"
      if [ -z "$loc" ] || [ "$saut" -ge 2 ]; then break; fi
      cible="$loc" ;;
    *) res="KO $code"; break ;;
  esac
done
suivre www "http://www/fr" "$res"

exit 0
