#!/usr/bin/env bash
# L7 (V4-1b) — réservation et solde d'une dépense de l'équipe SEO auprès de
# `/api/admin/seo-equipe/depense` (table de L6). Testable hors workflow (faux serveur).
#
#   depense.sh reserver <compte>          → réserve AVANT le CLI ; écrit id=, accorde=, budget=
#   depense.sh solder <id> <sortie.json>  → solde APRÈS le CLI (sortie = tableau `jq -s` de
#                                            `claude --output-format json`, vide ou absent si tué)
#
# Entrées (env) : SITE_URL, SEO_EQUIPE_JETON, SEMAINE, MODE (secours), DEMANDE_USD, RUN_ID,
#                 RUN_ATTEMPT. Sorties : lignes `cle=valeur` sur stdout (lues par le workflow).
# Codes : 0 accordé/soldé ; 2 refus du serveur (plafond, 409) ; 1 tout le reste (ÉCHEC FERMÉ :
#         le workflow ne lance AUCUN CLI sans un `0` de `reserver`).
# Sécurité (dépôt public) : jeton lu par curl sur stdin (`-K -`), jamais en argument, jamais
# `set -x` ; aucun texte de réponse du modèle n'est envoyé ni affiché (nombres et jetons seulement).
set -uo pipefail

: "${SITE_URL:?}" "${SEO_EQUIPE_JETON:?}"
URL="$SITE_URL/api/admin/seo-equipe/depense"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
echo "::add-mask::$SEO_EQUIPE_JETON"

appeler() { # $1 = fichier du corps JSON ; écrit la réponse dans $TMP/rep.json, rend le code HTTP
  local code
  code="$(printf 'header = "Authorization: Bearer %s"\n' "$SEO_EQUIPE_JETON" |
    curl -q -sS -o "$TMP/rep.json" -w '%{http_code}' --max-time 30 -K - \
      -H "content-type: application/json" --data-binary "@$1" "$URL" 2>/dev/null)" || code=000
  echo "$code"
}

nombre() { [[ "${1:-}" =~ ^[0-9]+(\.[0-9]+)?$ ]]; }

case "${1:-}" in
  reserver)
    compte="${2:-}"
    [[ "$compte" =~ ^[ABC]$ ]] || { echo "::error::Compte invalide."; exit 1; }
    : "${SEMAINE:?}" "${DEMANDE_USD:?}" "${RUN_ID:?}"
    nombre "$DEMANDE_USD" || { echo "::error::Demande invalide."; exit 1; }
    jq -n --arg s "$SEMAINE" --arg m "${MODE:-secours}" --arg c "$compte" \
      --arg r "$RUN_ID" --arg k "$RUN_ID-${RUN_ATTEMPT:-1}-$compte" --argjson d "$DEMANDE_USD" \
      '{action:"reserver", semaine:$s, mode:$m, compte:$c, demande_usd:$d, cle_idem:$k, run_id:$r}' \
      > "$TMP/corps.json" || exit 1
    code="$(appeler "$TMP/corps.json")"
    case "$code" in
      200)
        id="$(jq -r '.id // "" | strings' "$TMP/rep.json" 2>/dev/null | head -c 40)"
        accorde="$(jq -r '.accorde_usd | numbers' "$TMP/rep.json" 2>/dev/null)"
        budget="$(jq -r '.budget_cli_usd | numbers' "$TMP/rep.json" 2>/dev/null)"
        if ! [[ "$id" =~ ^[A-Za-z0-9_-]+$ ]] || ! nombre "$accorde" || ! nombre "$budget" ||
          awk -v b="$budget" 'BEGIN{exit !(b<=0)}'; then
          # Une réservation a pu être posée : elle reste comptée au maximum (jamais trop peu).
          echo "::error::Réservation : réponse 200 illisible (id, accorde_usd ou budget_cli_usd). Aucune dépense."
          exit 1
        fi
        echo "id=$id"; echo "accorde=$accorde"; echo "budget=$budget"; exit 0 ;;
      409)
        refus="$(jq -r '.refus // "" | strings' "$TMP/rep.json" 2>/dev/null | tr -cd 'a-z_' | head -c 40)"
        echo "refus=${refus:-inconnu}"; exit 2 ;;
      503) echo "::error::Réservation : table absente (L6 pas en ligne ?). Aucune dépense."; exit 1 ;;
      404) echo "::error::Réservation : jeton refusé ou route absente (404). Aucune dépense."; exit 1 ;;
      *)   echo "::error::Réservation : réponse inattendue (HTTP $code). Aucune dépense."; exit 1 ;;
    esac ;;

  solder)
    id="${2:-}"; sortie="${3:-/dev/null}"
    [[ "$id" =~ ^[A-Za-z0-9_-]{1,40}$ ]] || { echo "::error::Identifiant de réservation invalide."; exit 1; }
    # Seuls le coût déclaré et l'usage par modèle partent : jamais le texte de la réponse du modèle.
    # Passage tué sans ligne `result` : corps sans coût ⇒ le serveur compte la réservation ENTIÈRE.
    jq -c --arg id "$id" '
      ([ .[]? | select(type == "object" and .type == "result") ] | last) as $r
      | {action:"solder", id:$id}
        + (if ($r.total_cost_usd | type) == "number" then {total_cost_usd: $r.total_cost_usd} else {} end)
        + (if ($r.modelUsage | type) == "object" then {modelUsage: ($r.modelUsage | with_entries(
             .value |= {inputTokens, outputTokens, cacheCreationInputTokens, cacheReadInputTokens, costUSD}))}
           else {} end)' "$sortie" > "$TMP/corps.json" 2>/dev/null ||
      jq -nc --arg id "$id" '{action:"solder", id:$id}' > "$TMP/corps.json"
    # Sortie vide (/dev/null, fichier vide) : jq ne rend rien ⇒ même corps minimal.
    [ -s "$TMP/corps.json" ] || jq -nc --arg id "$id" '{action:"solder", id:$id}' > "$TMP/corps.json"
    code="$(appeler "$TMP/corps.json")"
    case "$code" in
      200)
        cout="$(jq -r '.cout_compte_usd | numbers' "$TMP/rep.json" 2>/dev/null)"
        nombre "$cout" || { echo "::error::Solde : réponse 200 illisible."; exit 1; }
        dep="$(jq -r 'if .depassement == true then "oui" else "non" end' "$TMP/rep.json" 2>/dev/null)"
        alerte="$(jq -r '.alerte // "" | strings' "$TMP/rep.json" 2>/dev/null | tr -cd 'a-z_' | head -c 40)"
        echo "cout=$cout"; echo "depassement=${dep:-non}"; echo "alerte=$alerte"; exit 0 ;;
      409)
        refus="$(jq -r '.refus // "" | strings' "$TMP/rep.json" 2>/dev/null | tr -cd 'a-z_' | head -c 40)"
        echo "::warning::Solde refusé (${refus:-inconnu}) : la réservation reste comptée telle quelle."
        echo "refus=${refus:-inconnu}"; exit 2 ;;
      *) echo "::error::Solde : réponse inattendue (HTTP $code) ; la réservation reste comptée au maximum."; exit 1 ;;
    esac ;;

  *) echo "usage : depense.sh reserver <A|B|C> | solder <id> <sortie.json>"; exit 1 ;;
esac
