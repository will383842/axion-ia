#!/usr/bin/env bash
# Contrôle externe de disponibilité (fiche P-obs-10). Lancé par
# .github/workflows/uptime-external.yml ; testable hors ligne via UPTIME_FIXTURES.
#
# Liste FIXE de pages, choisies parce qu'elles sont ÉDITORIALES et DURABLES
# (hub connaissances, FAQ, portrait officiel en galerie, page service × ville
# « formations à Lyon ») : on ne sonde pas un article de blog ou une actualité
# qui peut être dépublié. Si l'une de ces pages disparaît volontairement, la
# changer ICI (une ligne) — pas ailleurs.
#
# Règle : une URL n'alerte qu'après UPTIME_SEUIL (2) échecs DE SUITE sur elle.
# Le message Telegram ne contient que le chemin et le code HTTP.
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
  "galerie|/fr/galerie/williams-jullin-portrait-officiel|ok"
  "service-ville|/fr/formations/par-ville/lyon|ok"
  "robots|/robots.txt|contient:Sitemap:"
  "sitemap-index|/sitemap-index.xml|contient:<sitemapindex"
  "llms|/llms.txt|nonvide"
  "healthz|/api/healthz|ok"
)

envoyer() {
  if [ -n "${UPTIME_ENVOI:-}" ]; then "$UPTIME_ENVOI" "$1"; return; fi
  if [ -n "${TELEGRAM_BOT_TOKEN:-}" ] && [ -n "${TELEGRAM_CHAT_ID:-}" ]; then
    curl -sX POST "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage" \
      -d "chat_id=${TELEGRAM_CHAT_ID}" --data-urlencode "text=$1" >/dev/null || true
  else
    echo "::warning::Secrets Telegram absents — alerte non envoyée."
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

echec=0
suivre() { # CLE CHEMIN RESULTAT
  local cle="$1" chemin="$2" res="$3" f="$ETAT/$1.fails" n
  n="$(cat "$f" 2>/dev/null || echo 0)"
  if [ "${res%% *}" = "OK" ]; then echo 0 >"$f"; return; fi
  n=$((n + 1)); echo "$n" >"$f"
  echo "::warning::${chemin} ${res#KO } (échec ${n}/${SEUIL})"
  if [ "$n" -ge "$SEUIL" ]; then
    echec=1
    # Une seule alerte, au franchissement du seuil.
    [ "$n" -eq "$SEUIL" ] && envoyer "${chemin} ${res#KO }"
  fi
}

for ligne in "${LISTE[@]}"; do
  IFS='|' read -r cle chemin regle <<<"$ligne"
  recuperer "$cle" "${BASE}${chemin}"
  res="$(juger "$regle")"; rm -f "$CORPS"
  suivre "$cle" "$chemin" "$res"
done

# http://www → https en UN SEUL saut : 301/308 vers une URL qui répond 2xx directement.
HOTE="${BASE#https://}"
recuperer www "http://www.${HOTE}/fr"
code1="$CODE"; loc1="$LOC"; rm -f "$CORPS"
res="KO $code1"
case "$code1" in
  301|302|307|308)
    if [ -n "$loc1" ]; then
      recuperer www-cible "$loc1"
      case "$CODE" in 2??) res=OK ;; *) res="KO $CODE" ;; esac
      rm -f "$CORPS"
    fi ;;
esac
suivre www "http://www/fr" "$res"

exit "$echec"
