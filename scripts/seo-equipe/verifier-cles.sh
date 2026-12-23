#!/usr/bin/env bash
# Lot 14 — teste les clés API Anthropic AVANT toute dépense, dans l'ordre A, B, C.
# Requête minimale (max_tokens 1). Une clé est « vide » si elle est absente/vide, refusée (401),
# ou si l'API répond 400 avec « credit balance ». Les autres codes (429, 5xx, réseau) ne prouvent
# pas un crédit épuisé : la clé est gardée (le passage lui-même rebascule si « credit balance »).
# PLAFOND DE DÉPENSE atteint (« usage limit », « spend limit ») : ARRÊT. Aucun compte suivant n'est testé ni rendu :
# il peut être payé. Les comptes utilisables AVANT lui dans la liste restent utilisables.
# Entrée : AUTORISES (liste de comptes, défaut « A », cf. vars.COMPTES_ROBOT_AUTORISES).
# Sorties ($GITHUB_OUTPUT) : etat=ok|vide|plafond  compte=A|B|C  restants=<comptes utilisables, ex. "A B">
#                            vides=<comptes vides>  absents=<comptes sans secret>
# COMPTE_SEUL=oui (un job par compte) : ne parle que du compte testé, jamais des autres.
# Sécurité : aucune valeur de clé en argument (config curl lue sur stdin), jamais `set -x`,
# aucune réponse de l'API affichée, aucun message Telegram ne contient de clé.
set -uo pipefail

URL="${ANTHROPIC_TEST_URL:-https://api.anthropic.com/v1/messages}"
MODELE="${ANTHROPIC_TEST_MODELE:-claude-haiku-5-5}"
SORTIE="${GITHUB_OUTPUT:-/dev/null}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
# Même motif que claude-credit-api.yml et l'étape Passage de seo-equipe-api.yml.
PLAFOND_ATTEINT='usage limit|spend(ing)? limit'

alerte_telegram() {
  local texte="$1"
  if [ -z "${TELEGRAM_BOT_TOKEN:-}" ] || [ -z "${TELEGRAM_CHAT_ID:-}" ]; then
    echo "::warning::Alerte Telegram non envoyée (secrets TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID absents)."
    return 0
  fi
  echo "::add-mask::$TELEGRAM_BOT_TOKEN"
  printf 'url = "https://api.telegram.org/bot%s/sendMessage"\ndata-urlencode = "chat_id=%s"\n' \
    "$TELEGRAM_BOT_TOKEN" "$TELEGRAM_CHAT_ID" |
    curl -q -sS -o /dev/null --max-time 20 -K - --data-urlencode "text=$texte" ||
    echo "::warning::Alerte Telegram en échec."
}

# Mode « alerte » : `verifier-cles.sh alerte "texte"` envoie seulement le message Telegram.
if [ "${1:-}" = "alerte" ]; then
  alerte_telegram "${2:-🔧 Technique : alerte équipe SEO (secours).}"
  exit 0
fi

# P-autonomie-2 : seuls les comptes de AUTORISES (ordre de la liste) sont essayés. Découpe sur les virgules
# et les espaces SEULEMENT ; chaque morceau doit être exactement A, B ou C. Un seul morceau autre (« aucun »,
# « tous sauf B », « A;B »…), ou une liste vide : repli sur A seul. Un compte hors liste n'est ni lu ni testé
# (sa clé n'est jamais envoyée nulle part).
autorises=""; invalide=non
for tok in $(printf '%s' "${AUTORISES:-}" | tr ',' ' '); do
  case "$tok" in
    A|B|C) case " $autorises " in *" $tok "*) ;; *) autorises="$autorises $tok" ;; esac ;;
    *) invalide=oui ;;
  esac
done
if [ "$invalide" = "oui" ] || [ -z "$(echo $autorises)" ]; then
  [ "$invalide" = "oui" ] && echo "::warning::Liste de comptes autorisés illisible : repli sur le compte A seul."
  autorises=" A"
fi

# Mode « comptes » (P-autonomie-14) : `verifier-cles.sh comptes` écrit la liste retenue et ne lit AUCUNE clé.
if [ "${1:-}" = "comptes" ]; then
  echo "comptes=$(echo $autorises)" >> "$SORTIE"
  echo "Comptes autorisés :$autorises."
  exit 0
fi

# Dernier compte autorisé de la liste (pour ne pas annoncer une clé suivante qui n'existe pas).
dernier=""; for X in $autorises; do dernier="$X"; done

vides=""; absents=""; restants=""; choisi=""; plafond=""
for X in $autorises; do
  var="ANTHROPIC_API_KEY_COMPTE_$X"
  cle="${!var:-}"
  if [ -z "$cle" ]; then
    absents="$absents $X"
    if [ "$X" = "C" ]; then
      echo "Compte C : secret absent, ignoré (3e clé optionnelle)."
    else
      echo "::warning::Compte $X : secret absent du dépôt."
    fi
    continue
  fi
  echo "::add-mask::$cle"
  code="$(printf 'header = "x-api-key: %s"\n' "$cle" |
    curl -q -sS -o "$TMP/corps-$X" -w '%{http_code}' --max-time 30 -K - \
      -H "anthropic-version: 2023-06-01" -H "content-type: application/json" \
      --data "{\"model\":\"$MODELE\",\"max_tokens\":1,\"messages\":[{\"role\":\"user\",\"content\":\"ok\"}]}" \
      "$URL" 2>/dev/null)" || code="000"
  vide=non
  if [[ "$code" =~ ^(400|402|403|429)$ ]] && grep -qiE "$PLAFOND_ATTEINT" "$TMP/corps-$X" 2>/dev/null; then plafond="$X"
  elif [ "$code" = "401" ]; then vide=oui
  elif [ "$code" = "400" ] && grep -qi "credit balance" "$TMP/corps-$X" 2>/dev/null; then vide=oui
  fi
  rm -f "$TMP/corps-$X"
  if [ -n "$plafond" ]; then
    echo "::warning::Plafond de dépense atteint sur le compte $X (HTTP $code) : aucun compte suivant n'est essayé."
    break
  fi
  if [ "$vide" = "oui" ]; then
    echo "Compte $X : vide ou refusé (HTTP $code)."
    vides="$vides $X"
    if [ "${COMPTE_SEUL:-}" = "oui" ]; then
      # Un job par compte : ce job ignore s'il reste un compte après lui, il ne l'annonce donc pas.
      alerte_telegram "🔧 Technique : clé API compte $X vide (équipe SEO, secours)."
    elif [ "$X" = "$dernier" ]; then
      alerte_telegram "🔧 Technique : clé API compte $X vide (équipe SEO, secours). Crédit du compte $X épuisé."
    else
      alerte_telegram "🔧 Technique : clé API compte $X vide (équipe SEO, secours). Passage sur la clé suivante."
    fi
  else
    echo "Compte $X : utilisable (HTTP $code)."
    restants="$restants $X"
    [ -z "$choisi" ] && choisi="$X"
  fi
done

[ "${COMPTE_SEUL:-}" = "oui" ] || for X in A B C; do
  case " $autorises " in *" $X "*) ;; *) echo "Compte $X non autorisé : ignoré." ;; esac
done

{
  echo "vides=$(echo $vides)"
  echo "absents=$(echo $absents)"
  echo "restants=$(echo $restants)"
} >> "$SORTIE"

if [ -z "$choisi" ] && [ -n "$plafond" ]; then
  echo "etat=plafond" >> "$SORTIE"
  echo "::error::Plafond de dépense atteint sur le compte $plafond : arrêt SANS passer à un autre compte, aucune dépense."
  alerte_telegram "🔧 Technique : plafond de dépense atteint sur le compte API $plafond (équipe SEO) : secours arrêté sans dépense, aucun autre compte essayé."
elif [ -z "$choisi" ] && [ "${COMPTE_SEUL:-}" = "oui" ]; then
  # « Toutes les clés sont vides » n'est annoncé que par le job Bilan, quand tous les comptes ont répondu.
  echo "etat=vide" >> "$SORTIE"
elif [ -z "$choisi" ]; then
  echo "etat=vide" >> "$SORTIE"
  echo "::error::Toutes les clés API sont vides ou absentes : aucune dépense."
  alerte_telegram "🔧 Technique : toutes les clés API sont vides : la routine forfait Max reprend (équipe SEO, secours arrêté sans dépense)."
else
  { echo "etat=ok"; echo "compte=$choisi"; } >> "$SORTIE"
fi
exit 0
