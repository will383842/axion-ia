#!/usr/bin/env bash
# GARDE-ARGENT : une PR qui touche la dépense de l'équipe SEO ou des robots d'IA ne rend « Gate A · couverture »
# vert qu'avec un verdict de relecture posé SUR SON COMMIT DE TÊTE. « Gate A · couverture » est un contexte exigé
# par la protection de `main` : sans verdict, la fusion automatique attend. Prévient une fusion par oubli.
#
# Verdict = une ligne seule, dans un commentaire de la PR écrit par le propriétaire du dépôt :
#     VERDICT-ARGENT BON <sha complet>          (ou : VERDICT-ARGENT A-CORRIGER <sha complet>)
# Le dernier verdict pour ce commit gagne ; un nouveau push le périme. Ensuite : relancer les jobs en échec.
#
# LIMITE : toutes les sessions écrivent sous le compte du propriétaire. Cette garde arrête l'oubli et les robots
# à GITHUB_TOKEN ; elle ne prouve pas QUI a relu, et une PR qui modifie ci.yml peut la retirer (à voir en relecture).
#
# Appelée par ci.yml si vars.GARDE_ARGENT = « true » (éteinte par défaut). Entrées : REPO, PR, HEAD_SHA, GH_TOKEN.
# Échec FERMÉ : liste des fichiers ou des commentaires illisible = rouge.
set -uo pipefail

CHEMINS='^(src/server/seo-pilotage/equipe/(depense/|plafonds\.ts$|verrou\.ts$)|src/app/api/admin/seo-equipe/|scripts/seo-equipe/|scripts/ci/garde-argent\.sh$|\.github/workflows/(seo-equipe-api|claude-credit-api|coolify-cles-anthropic)\.yml$|src/server/(actions/equipe|equipe/textes)/plafonds\.ts$|src/server/content-gen/(plafonds-console|alertes-budget|alertes-budget-lecture)\.ts$|scripts/content-gen/poser-plafonds|prisma/migrations/[^/]*depense)'

rouge() {
  echo "::error::GARDE-ARGENT : $1"
  exit 1
}

[[ "${PR:-}" =~ ^[0-9]+$ && "${HEAD_SHA:-}" =~ ^[0-9a-f]{40}$ && -n "${REPO:-}" ]] || rouge "numéro de PR, commit ou dépôt illisible."

# Ancien ET nouveau nom : un renommage ne sort pas un fichier d'argent de la garde.
fichiers="$(gh api --paginate "repos/$REPO/pulls/$PR/files?per_page=100" -q '.[] | .filename, (.previous_filename // empty)')" ||
  rouge "liste des fichiers de la PR illisible."
[ -n "$fichiers" ] || rouge "liste des fichiers de la PR vide."
total="$(gh api "repos/$REPO/pulls/$PR" -q '.changed_files')" || rouge "PR illisible."
[[ "$total" =~ ^[0-9]+$ ]] || rouge "nombre de fichiers illisible."
# Liste tronquée (pagination coupée, plafond de 3000 fichiers de l'API) : on ne conclut pas « pas d'argent ».
[ "$(wc -l <<<"$fichiers")" -ge "$total" ] || rouge "liste des fichiers incomplète."

argent="$(grep -E "$CHEMINS" <<<"$fichiers" | sort -u)"
if [ -z "$argent" ]; then
  echo "GARDE-ARGENT : aucun fichier d'argent, rien à exiger."
  exit 0
fi
echo "GARDE-ARGENT : fichiers d'argent dans cette PR :"
sed 's/^/  /' <<<"$argent"

verdicts="$(gh api --paginate "repos/$REPO/issues/$PR/comments?per_page=100" \
  -q '.[] | select(.author_association == "OWNER") | .body')" || rouge "commentaires de la PR illisibles."
dernier="$(tr -d '\r' <<<"$verdicts" | grep -xE "VERDICT-ARGENT (BON|A-CORRIGER) $HEAD_SHA" | tail -n 1)"
case "$dernier" in
  "VERDICT-ARGENT BON $HEAD_SHA") echo "GARDE-ARGENT : verdict BON pour ce commit." ;;
  "") rouge "aucun verdict pour le commit $HEAD_SHA. Après relecture (Opus), commenter la PR avec la ligne « VERDICT-ARGENT BON $HEAD_SHA », puis relancer les jobs en échec." ;;
  *) rouge "le dernier verdict pour ce commit est A-CORRIGER." ;;
esac
