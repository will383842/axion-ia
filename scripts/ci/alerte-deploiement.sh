#!/usr/bin/env bash
# Alerte « Échec déploiement » : une par panne (au premier échec depuis le dernier succès), une au
# retour. Passe par le site ; s'il ne relaie pas, envoi direct de GitHub vers Telegram.
# Appelé par .github/workflows/deploy-coolify.yml (jobs precheck, deploy, notify).
#
# PAYLOAD           corps JSON de /api/internal/deploy-notify (champ `success`)
# NATURE            site (défaut) | worker : un autre genre de panne s'annonce à nouveau
# DEPLOIEMENT_REEL  "false" : rien n'a été mis en ligne, la panne en cours ne se referme pas
# ETAT_PANNE        fichier de mémoire (cache Actions) ; vide = sans mémoire, on alerte toujours
# REVALIDATE_SECRET, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID
#
# Sort toujours 0 : une alerte ne change jamais le verdict d'un déploiement. Aucun secret au journal.
set -u

SITE="${SITE:-https://axion-ia.com}"
NATURE="${NATURE:-site}"

success=$(jq -r '.success' <<<"${PAYLOAD}" 2>/dev/null || echo "")
[ "${success}" = "true" ] || success=false

avant=""
if [ -n "${ETAT_PANNE:-}" ] && [ -f "${ETAT_PANNE}" ]; then
  avant=$(cat "${ETAT_PANNE}" 2>/dev/null || echo "")
fi
[ "${avant}" = "ok" ] && avant=""

silencieux=false
retour=false
if [ "${success}" = "false" ]; then
  # Même panne déjà annoncée : le site la journalise, personne n'est re-sonné.
  if [ "${avant}" = "${NATURE}" ]; then
    silencieux=true
    PAYLOAD=$(jq -c '. + {silencieux:true}' <<<"${PAYLOAD}")
  fi
elif [ -n "${avant}" ] && [ "${DEPLOIEMENT_REEL:-true}" = "true" ]; then
  retour=true
  PAYLOAD=$(jq -c '.retour = true | .subject = (("[retour après panne] " + (.subject // ""))[0:300])' <<<"${PAYLOAD}")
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

# La mémoire ne change que si l'alerte (ou le retour) est réellement partie.
if [ "${livree}" = "true" ] && [ -n "${ETAT_PANNE:-}" ]; then
  nouveau=""
  [ "${success}" = "false" ] && nouveau="${NATURE}"
  [ "${retour}" = "true" ] && nouveau="ok"
  if [ -n "${nouveau}" ] && [ "${nouveau}" != "${avant}" ]; then
    mkdir -p "$(dirname "${ETAT_PANNE}")"
    printf '%s\n' "${nouveau}" >"${ETAT_PANNE}"
    [ -z "${GITHUB_OUTPUT:-}" ] || echo "change=true" >>"${GITHUB_OUTPUT}"
  fi
fi
exit 0
