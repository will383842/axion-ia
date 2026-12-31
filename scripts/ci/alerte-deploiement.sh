#!/usr/bin/env bash
# Alerte « Échec déploiement » : une par panne (au premier échec depuis le dernier succès), une au
# retour. Passe par le site ; s'il ne relaie pas, envoi direct de GitHub vers Telegram.
# Appelé par .github/workflows/deploy-coolify.yml (jobs alerte_blocage, notify).
#
# PAYLOAD           corps JSON de /api/internal/deploy-notify (champ `success`)
# NATURE            site (défaut) | worker : un autre genre de panne s'annonce à nouveau
# DEPLOIEMENT_REEL  "false" : rien n'a été mis en ligne, la panne en cours ne se referme pas
# ETAT_PANNE        fichier de mémoire (cache Actions) ; vide = sans mémoire, on alerte toujours.
#                   Contenu : « site|worker|retour|ok <numéro du passage> ».
#                   « retour » = retour pas encore délivré : une nouvelle panne sonne quand même.
#                   « ok N » = dernier succès mis en ligne : un échec d'un passage antérieur est tu.
# GITHUB_RUN_ID     numéro du passage : seul un passage au moins aussi récent referme la panne
# REVALIDATE_SECRET, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID
#
# Sort toujours 0 : une alerte ne change jamais le verdict d'un déploiement. Aucun secret au journal.
set -u

SITE="${SITE:-https://axion-ia.com}"
NATURE="${NATURE:-site}"

success=$(jq -r '.success' <<<"${PAYLOAD}" 2>/dev/null || echo "")
[ "${success}" = "true" ] || success=false

RUN="${GITHUB_RUN_ID:-0}"
[[ "${RUN}" =~ ^[0-9]+$ ]] || RUN=0
avant=""
avant_run=0
if [ -n "${ETAT_PANNE:-}" ] && [ -f "${ETAT_PANNE}" ]; then
  read -r avant avant_run <"${ETAT_PANNE}" 2>/dev/null || true
fi
[[ "${avant_run:-}" =~ ^[0-9]+$ ]] || avant_run=0
# Échec d'un lot plus ancien que le dernier succès noté : déjà dépassé, personne n'est sonné.
depasse=false
if [ "${avant}" = "ok" ]; then
  avant=""
  [ "${RUN}" -gt 0 ] && [ "${RUN}" -lt "${avant_run}" ] && depasse=true
fi

# Écrit la mémoire seulement si elle change (le workflow ne l'enregistre qu'alors).
retenir() {
  [ -n "${ETAT_PANNE:-}" ] || return 0
  [ -f "${ETAT_PANNE}" ] && [ "$(cat "${ETAT_PANNE}")" = "$1" ] && return 0
  mkdir -p "$(dirname "${ETAT_PANNE}")"
  printf '%s\n' "$1" >"${ETAT_PANNE}"
  [ -z "${GITHUB_OUTPUT:-}" ] || echo "change=true" >>"${GITHUB_OUTPUT}"
}
# Le passage le plus récent à battre pour refermer la panne.
recent=$((RUN > avant_run ? RUN : avant_run))

silencieux=false
retour=false
if [ "${success}" = "false" ]; then
  # Même panne déjà annoncée : le site la journalise, personne n'est re-sonné.
  if [ "${avant}" = "${NATURE}" ] || [ "${depasse}" = "true" ]; then
    silencieux=true
    PAYLOAD=$(jq -c '. + {silencieux:true}' <<<"${PAYLOAD}")
    [ "${depasse}" = "true" ] || retenir "${NATURE} ${recent}"
  fi
elif [ -n "${avant}" ] && [ "${DEPLOIEMENT_REEL:-true}" = "true" ] && [ "${RUN}" -ge "${avant_run}" ]; then
  # Un lot plus ancien qui finit après l'échec d'un plus récent ne referme rien.
  retour=true
  PAYLOAD=$(jq -c '.retour = true | .subject = (("[retour après panne] " + (.subject // ""))[0:300])' <<<"${PAYLOAD}")
elif [ -z "${avant}" ] && [ "${DEPLOIEMENT_REEL:-true}" = "true" ] && [ "${RUN}" -gt "${avant_run}" ]; then
  # Succès ordinaire : noté, pour taire l'échec tardif d'un lot plus ancien.
  retenir "ok ${RUN}"
fi

livree=false
if [ -n "${REVALIDATE_SECRET:-}" ]; then
  reponse=$(mktemp)
  code=$(curl -sS -o "${reponse}" -w '%{http_code}' -m 30 \
    -X POST "${SITE}/api/internal/deploy-notify" \
    -H "Content-Type: application/json" \
    -H "X-Revalidate-Secret: ${REVALIDATE_SECRET}" \
    --data "${PAYLOAD}") || code="000"
  if [ "${code}" = "200" ] && ! grep -q '"livree":false' "${reponse}"; then
    livree=true
    echo "::notice::Notification de déploiement remise au site (success=${success}, silencieux=${silencieux})."
  else
    echo "::warning::Notification non relayée par le site (HTTP ${code})."
  fi
  rm -f "${reponse}"
fi

[ "${silencieux}" = "true" ] && exit 0

# Voie directe : seulement pour une panne ou son retour, jamais pour un succès ordinaire.
if [ "${livree}" = "false" ] && { [ "${success}" = "false" ] || [ "${retour}" = "true" ]; }; then
  if [ -n "${TELEGRAM_BOT_TOKEN:-}" ] && [ -n "${TELEGRAM_CHAT_ID:-}" ]; then
    titre="🔴 Échec déploiement"
    [ "${retour}" = "true" ] && titre="✅ Déploiement réussi (retour après panne)"
    texte=$(jq -r --arg t "${titre}" \
      '[$t + " (envoi direct, site muet)",
        "SHA : " + (.sha // "?"), "Commit : " + (.subject // ""),
        "Build : " + (.buildResult // "?") + " · deploy : " + (.deployResult // "?"),
        (.runUrl // "")] | join("\n")' <<<"${PAYLOAD}")
    retour_tg=$(curl -sS -m 25 -X POST "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage" \
      --data-urlencode "chat_id=${TELEGRAM_CHAT_ID}" \
      --data-urlencode "text=${texte}" 2>/dev/null) || retour_tg=""
    if grep -q '"ok":true' <<<"${retour_tg}"; then
      livree=true
      echo "::notice::Alerte envoyée directement à Telegram."
    fi
  fi
  [ "${livree}" = "true" ] || echo "::warning::Alerte NON délivrée (ni par le site, ni par Telegram) : le passage suivant réessaiera."
fi

# Une panne ou un retour ne se notent que s'ils sont réellement partis ; un retour resté en
# souffrance est noté comme tel, pour qu'une nouvelle panne ne soit pas tue.
if [ "${success}" = "false" ]; then
  [ "${livree}" = "true" ] && retenir "${NATURE} ${recent}"
elif [ "${retour}" = "true" ]; then
  if [ "${livree}" = "true" ]; then retenir "ok ${RUN}"; else retenir "retour ${avant_run}"; fi
fi
exit 0
