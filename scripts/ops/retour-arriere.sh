#!/usr/bin/env bash
# retour-arriere.sh — R15 : remet en ligne une version PRÉCÉDENTE du site, sur demande.
# Procédure complète : docs/runbooks/retour-arriere-mise-en-ligne.md. À lancer à la main, depuis un
# clone à jour (`git fetch origin`). Ne touche NI à la base NI au worker.
#
#   scripts/ops/retour-arriere.sh <SHA>               # essai à blanc : contrôle, n'écrit RIEN
#   scripts/ops/retour-arriere.sh <SHA> --appliquer   # remet réellement <SHA> en ligne
#
# Variables (--appliquer) : COOLIFY_URL, COOLIFY_API_TOKEN, COOLIFY_APP_UUID ; facultatives :
# CLOUDFLARE_API_TOKEN + CLOUDFLARE_ZONE_ID (purge). `docker login ghcr.io` avec écriture des paquets.
set -euo pipefail

DEPOT="will383842/axion-ia"
IMAGE="ghcr.io/${DEPOT}"
SITE="${SITE_URL:-https://axion-ia.com}/fr"
ATTENTE_MAX_S="${ATTENTE_MAX_S:-1200}"

refus() { echo "REFUS : $*" >&2; exit 1; }

cible="" appliquer=0
for a in "$@"; do
  case "$a" in
    --appliquer) appliquer=1 ;;
    *) cible="$a" ;;
  esac
done
[[ "$cible" =~ ^[0-9a-f]{7,40}$ ]] || refus "usage : $0 <SHA> [--appliquer]"

sha_en_ligne() {
  # Paramètre unique : une page gardée par Cloudflare rendrait l'ancienne version (avant la purge).
  curl -sI -m 20 "${SITE}?retour=$(date +%s)${RANDOM}" | tr -d '\r' | awk -F': ' 'tolower($1)=="x-axion-build-sha" {print $2}'
}

prod="$(sha_en_ligne || true)"
[[ "$prod" =~ ^[0-9a-f]{7,40}$ ]] || refus "version en ligne illisible (en-tête x-axion-build-sha)."
prod="$(git rev-parse --verify -q "${prod}^{commit}")" || refus "version en ligne inconnue de ce clone : git fetch origin."
cible="$(git rev-parse --verify -q "${cible}^{commit}")" || refus "SHA visé inconnu de ce clone : git fetch origin."
{ [ "$cible" != "$prod" ] && git merge-base --is-ancestor "$cible" "$prod"; } ||
  refus "le SHA visé doit être PLUS ANCIEN que la version en ligne (${prod:0:7})."

migrations="$(git diff --name-only "$cible" "$prod" -- prisma/migrations)"
[ -z "$migrations" ] ||
  refus "une migration sépare les deux versions : la base a changé. Corriger vers l'avant.
$migrations"

etiquette="${IMAGE}:sha-${cible:0:7}"
echo "En ligne : ${prod:0:7}. Visé : ${cible:0:7} (${etiquette}). Aucune migration entre les deux."
if [ "$appliquer" -ne 1 ]; then
  echo "Essai à blanc : rien n'a été écrit. Ajouter --appliquer pour agir."
  exit 0
fi

: "${COOLIFY_URL:?}" "${COOLIFY_API_TOKEN:?}" "${COOLIFY_APP_UUID:?}"

# Sans cela, le passage planifié (toutes les 10 min) remettrait `main` en ligne aussitôt.
etat="$(gh api "repos/${DEPOT}/actions/workflows/deploy-coolify.yml" --jq .state)" ||
  refus "état de la mise en ligne illisible."
[ "$etat" = "disabled_manually" ] ||
  refus "désactiver d'abord la mise en ligne : gh workflow disable deploy-coolify.yml -R ${DEPOT}"
en_vol="$(gh api "repos/${DEPOT}/actions/workflows/deploy-coolify.yml/runs?per_page=20" \
  --jq '[.workflow_runs[]|select(.status!="completed")]|length')" || refus "runs illisibles."
[ "$en_vol" = "0" ] ||
  refus "une mise en ligne est en cours (elle écraserait l'image) : attendre ou l'annuler."

docker buildx imagetools inspect "$etiquette" >/dev/null || refus "image ${etiquette} introuvable."
docker buildx imagetools create -t "${IMAGE}:latest" "$etiquette"

# Le jeton passe par l'entrée standard : jamais dans la liste des processus.
printf 'header = "Authorization: Bearer %s"\n' "$COOLIFY_API_TOKEN" |
  curl -fsS -m 30 --config - -X POST --data-urlencode "uuid=${COOLIFY_APP_UUID}" \
    --data-urlencode "force=true" "${COOLIFY_URL}/api/v1/deploy" >/dev/null
echo "Déploiement demandé à Coolify."

debut="$(date +%s)"
until [[ "$(sha_en_ligne || true)" == "${cible:0:7}"* ]]; do
  [ $(($(date +%s) - debut)) -lt "$ATTENTE_MAX_S" ] ||
    refus "la version ${cible:0:7} n'est pas servie après ${ATTENTE_MAX_S} s : regarder Coolify."
  sleep 20
done

if [ -n "${CLOUDFLARE_API_TOKEN:-}" ] && [ -n "${CLOUDFLARE_ZONE_ID:-}" ]; then
  printf 'header = "Authorization: Bearer %s"\n' "$CLOUDFLARE_API_TOKEN" |
    curl -fsS -m 30 --config - -X POST -H "Content-Type: application/json" \
      --data '{"purge_everything":true}' \
      "https://api.cloudflare.com/client/v4/zones/${CLOUDFLARE_ZONE_ID}/purge_cache" >/dev/null ||
    echo "ATTENTION : purge Cloudflare en échec, purger à la main."
else
  echo "ATTENTION : cache Cloudflare non purgé (variables absentes), purger à la main."
fi

echo "Version ${cible:0:7} servie."
echo "ENSUITE : annuler la cause sur main (git revert), fusionner, puis"
echo "  gh workflow enable deploy-coolify.yml -R ${DEPOT} && gh workflow run deploy-coolify.yml -R ${DEPOT}"
