#!/usr/bin/env bash
# Équipe SEO (secours API) — les branches de l'agent sortent, sont contrôlées, puis poussées (lot A, P-autonomie-3).
#
#   pousser.sh sortir      job de l'agent, après lui : paquet git chiffré → sorties du job (livraison, paquet_1 à _4)
#   pousser.sh recevoir    job « pousser » : PAQUET_1 à _4 → $RUNNER_TEMP/livraison.bundle
#   pousser.sh controler   sans jeton GitHub : juge chaque branche → $RUNNER_TEMP/branches-retenues
#   pousser.sh pousser     GH_TOKEN : pousse les branches retenues, n'exécute que git
#
# QUI ÉCRIT : le job de l'agent est en lecture seule. Seul le job « pousser » a `contents: write` ; il n'a ni agent,
# ni clé d'API, et ne fait jamais de checkout d'une branche de l'agent (objets git lus, jamais exécutés).
# CONTRÔLES, échec fermé : nom seo-equipe/<semaine>-<chantier>, 3 branches au plus, ancêtre commun avec main,
# historique linéaire, TOUT chemin touché par TOUT commit permis par scripts/ci/seo-correcteur-chemins.ts (le dépôt
# est public : un fichier ajouté puis retiré y reste lisible), ni clé ni jeton, branche encore absente du dépôt.
# ÉTEINT PAR DÉFAUT : chaque commande refuse sans POUSSEE=true ET A_BLANC=false, exactement.
#
# TRANSPORT : aucun artefact (dépôt public). Le paquet n'est pas encore contrôlé et une sortie de job s'affiche dès
# qu'un `env:` l'évalue : il est chiffré (AES-256) puis scellé (HMAC, vérifié AVANT de déchiffrer), lié au run, écrit
# en lettres a-p (GitHub jette une sortie qui contient la valeur d'un secret). Même méthode qu'etat-passage.sh.
# Quatre morceaux de 120 000 lettres : une variable d'environnement est limitée à 128 Ko, les sorties d'un job à 1 Mo.
#
# LIMITE : une branche poussée par GITHUB_TOKEN ne lance pas la CI, et ce jeton n'ouvre pas de PR ici. Le pilote ouvre
# la PR à la main tant que l'App GitHub n'existe pas.
#
# Dépôt public : jamais `set -x`, jeton jamais en argument, aucun nom ni chemin choisi par l'agent recopié au journal
# avant d'être validé.
set -uo pipefail

RACINE="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
BRANCHES_MAX=3
MORCEAU=120000
RE_BRANCHE='^seo-equipe/[0-9]{4}-S[0-9]{2}-[a-z0-9]+(-[a-z0-9]+)*$'
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_SYSTEM=/dev/null GIT_TERMINAL_PROMPT=0

non() {
  echo "::error::$1 : rien n'est poussé."
  exit 1
}

[ "${POUSSEE:-}" = "true" ] || non "Poussée éteinte (SEO_EQUIPE_POUSSEE)"
[ "${A_BLANC:-}" = "false" ] || non "Passage à blanc"
: "${RUNNER_TEMP:?}" "${GITHUB_SHA:?}" "${GITHUB_RUN_ID:?}"
[[ "$GITHUB_SHA" =~ ^[0-9a-f]{40}$ ]] || non "Commit de départ illisible"
umask 077

PAQUET="$RUNNER_TEMP/livraison.bundle"
ZONE="$RUNNER_TEMP/poussee"
RETENUES="$RUNNER_TEMP/branches-retenues"
REFUS="$RUNNER_TEMP/branches-refusees"

AES=(openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -pass env:SEO_EQUIPE_JETON)
# Sceau lié au run. perl : openssl ne prend la clé d'un HMAC qu'en argument (visible dans la liste des processus).
sceau() {
  { printf 'paquet-equipe v1 %s ' "$GITHUB_RUN_ID"; printf '%s' "$1"; } |
    perl -MDigest::SHA=hmac_sha256_hex -e 'local $/; print hmac_sha256_hex(<STDIN>, $ENV{SEO_EQUIPE_JETON})' 2>/dev/null |
    tr '0-9a-f' 'a-p'
}

sortir() {
  local rc=0 code marque tout i
  : "${SEO_EQUIPE_JETON:?}" "${GITHUB_OUTPUT:?}"
  env -u SEO_EQUIPE_JETON bash "$RACINE/scripts/seo-equipe/agent-confine.sh" paquet "$PAQUET" || rc=$?
  if [ "$rc" = "3" ]; then
    echo "livraison=aucune" >> "$GITHUB_OUTPUT"
    echo "Aucune branche de l'équipe : rien à livrer."
    return 0
  fi
  # Posé AVANT toute suite : un paquet perdu en route rend le job « pousser » rouge, jamais muet.
  echo "livraison=oui" >> "$GITHUB_OUTPUT"
  [ "$rc" = "0" ] || non "Paquet de l'agent non sorti"
  code="$("${AES[@]}" -e < "$PAQUET" 2>/dev/null | od -An -v -tx1 | tr -d ' \n' | tr '0-9a-f' 'a-p')" && [ -n "$code" ] ||
    non "Paquet non chiffré"
  rm -f -- "$PAQUET"
  marque="$(sceau "$code")"
  [ "${#marque}" = "64" ] || non "Paquet non scellé"
  tout="$code$marque"
  [ "${#tout}" -le "$((4 * MORCEAU))" ] || non "Paquet trop gros"
  for i in 1 2 3 4; do
    printf 'paquet_%s=%s\n' "$i" "${tout:$(((i - 1) * MORCEAU)):MORCEAU}" >> "$GITHUB_OUTPUT"
  done
  echo "Paquet chiffré transmis au job « pousser »."
}

recevoir() {
  local tout code marque
  : "${SEO_EQUIPE_JETON:?}"
  rm -f -- "$PAQUET"
  tout="${PAQUET_1:-}${PAQUET_2:-}${PAQUET_3:-}${PAQUET_4:-}"
  [ "${#tout}" -gt 64 ] && [ "$((${#tout} % 2))" = "0" ] && [ -z "${tout//[a-p]/}" ] || non "Paquet absent ou illisible"
  code="${tout:0:${#tout}-64}"
  marque="$(sceau "$code")"
  [ "${#marque}" = "64" ] && [ "$marque" = "${tout: -64}" ] || non "Paquet altéré, d'un autre run ou d'un autre jeton"
  printf '%s' "$code" | tr 'a-p' '0-9a-f' | perl -0777 -ne 'print pack("H*", $_)' |
    "${AES[@]}" -d > "$PAQUET" 2>/dev/null || { rm -f -- "$PAQUET"; non "Paquet non déchiffré"; }
  echo "Paquet reçu."
}

g() { git -C "$ZONE" -c core.hooksPath=/dev/null -c core.quotePath=true "$@"; }

# Une branche. Rend 0 si elle peut partir, sinon écrit le motif (jamais un nom ou un chemin non validé).
juger() {
  local ref="$1" quoi="$2" fusions texte="$RUNNER_TEMP/historique" rc=0
  refuse() { echo "::error::$quoi : $1, elle n'est pas poussée."; return 1; }
  g merge-base refs/base "$ref" >/dev/null 2>&1 || { refuse "aucun ancêtre commun avec main"; return 1; }
  # Une fusion peut annuler sans bruit ce que main vient de poser, et l'agent n'a aucune raison d'en faire.
  fusions="$(g rev-list --count --merges "refs/base..$ref" 2>/dev/null)" || { refuse "historique illisible"; return 1; }
  [ "$fusions" = "0" ] || { refuse "commit de fusion dans l'historique"; return 1; }
  # Historique linéaire : les fichiers de CHAQUE commit couvrent aussi le diff net. Un nom hors ASCII ou avec un saut
  # de ligne sort entre guillemets (core.quotePath) : la liste blanche le refuse. Aucun fichier = refus.
  if ! g log --format= --name-only --no-renames "refs/base..$ref" > "$texte" 2>/dev/null; then
    rm -f -- "$texte"
    refuse "historique illisible"
    return 1
  fi
  (cd "$RACINE" && node --import tsx scripts/ci/seo-correcteur-chemins.ts) < "$texte" >/dev/null 2>&1 || rc=$?
  rm -f -- "$texte"
  [ "$rc" = "0" ] || { refuse "chemin interdit (ou aucun fichier) dans l'historique"; return 1; }
  if ! g log -p -U0 --format='%an %ae %cn %ce%n%B' --text --no-ext-diff --no-textconv --no-renames "refs/base..$ref" > "$texte" 2>/dev/null; then
    rm -f -- "$texte"
    refuse "historique illisible"
    return 1
  fi
  grep -aqE 'sk-ant-[A-Za-z0-9_-]{40,}|gh[oprsu]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,}' "$texte" || rc=$?
  rm -f -- "$texte"
  [ "$rc" = "1" ] || { refuse "valeur qui ressemble à une clé ou à un jeton dans l'historique"; return 1; }
}

controler() {
  local ref b n=0
  : "${GITHUB_WORKSPACE:?}"
  rm -rf -- "$ZONE"
  rm -f -- "$RETENUES" "$REFUS"
  : > "$RETENUES"
  [ -f "$PAQUET" ] && [ ! -L "$PAQUET" ] || non "Paquet absent"
  # Un fichier « gitdir: … » ferait lire un autre dépôt : seul un vrai paquet est ouvert.
  case "$(head -c 15 -- "$PAQUET" | tr -d '\0')" in
    "# v2 git bundle" | "# v3 git bundle") ;;
    *) non "Paquet illisible" ;;
  esac
  # Dépôt NEUF, à côté de la copie de main : ni hooks, ni config, ni fichiers de l'agent.
  git clone -q --shared --no-checkout --no-tags --template= "$GITHUB_WORKSPACE" "$ZONE" 2>/dev/null &&
    g update-ref refs/base "$GITHUB_SHA" 2>/dev/null || non "Copie de main impossible"
  g -c fetch.fsckObjects=true fetch -q --no-tags "$PAQUET" '+refs/heads/seo-equipe/*:refs/depot/seo-equipe/*' 2>/dev/null ||
    non "Paquet illisible"
  # Ce job ne part que si l'agent a au moins une branche : aucune ici = paquet abîmé.
  [ -n "$(g for-each-ref --count=1 refs/depot/)" ] || non "Paquet illisible"
  while read -r ref; do
    b="${ref#refs/depot/}"
    if ! [[ "$b" =~ $RE_BRANCHE ]] || [ "${#b}" -gt 80 ]; then
      echo "::error::Nom de branche non conforme (seo-equipe/<semaine>-<chantier>) : elle n'est pas poussée."
      : > "$REFUS"
      continue
    fi
    juger "$ref" "Branche $b" || { : > "$REFUS"; continue; }
    if [ "$n" -ge "$BRANCHES_MAX" ]; then
      echo "::error::Plus de $BRANCHES_MAX branches : $b n'est pas poussée."
      : > "$REFUS"
      continue
    fi
    n=$((n + 1))
    printf '%s %s\n' "$(g rev-parse --verify "$ref^{commit}")" "$b" >> "$RETENUES"
  done < <(g for-each-ref --format='%(refname)' refs/depot/)
  echo "$n branche(s) retenue(s) après contrôle."
}

pousser() {
  local depot distants noms auth sha b echec=0
  : "${GH_TOKEN:?}" "${GITHUB_SERVER_URL:?}" "${GITHUB_REPOSITORY:?}" "${GITHUB_STEP_SUMMARY:?}"
  [ -f "$RETENUES" ] && [ "$(wc -l < "$RETENUES")" -le "$BRANCHES_MAX" ] || non "Contrôle absent"
  [ ! -e "$REFUS" ] || echec=1
  depot="$GITHUB_SERVER_URL/$GITHUB_REPOSITORY.git"
  distants="$(g ls-remote --heads "$depot" 2>/dev/null)" && [ -n "$distants" ] || non "Branches du dépôt illisibles"
  noms="$(cut -f2 <<<"$distants")" && [ -n "$noms" ] || non "Branches du dépôt illisibles"
  auth="$(printf 'x-access-token:%s' "$GH_TOKEN" | base64 -w0)"
  echo "::add-mask::$auth"
  while read -r sha b; do
    if ! [[ "$sha" =~ ^[0-9a-f]{40}$ && "$b" =~ $RE_BRANCHE ]]; then echec=1; continue; fi
    # Déjà là (autre session, passage précédent) : jamais réécrite, jamais avancée.
    # Pas de tube : avec pipefail, « grep -q » peut fermer le tube tôt et faire passer « trouvée » pour « absente ».
    if grep -Fxq -- "refs/heads/$b" <<<"$noms"; then
      echo "::error::Branche $b déjà présente sur le dépôt : elle n'est pas poussée."
      echec=1
      continue
    fi
    if GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=http.extraheader GIT_CONFIG_VALUE_0="AUTHORIZATION: basic $auth" \
      g push -q "$depot" "$sha:refs/heads/$b" 2>/dev/null; then
      echo "Poussée : $b"
      echo "- Branche poussée : $b (la CI ne part pas seule : ouvrir la PR à la main)" >> "$GITHUB_STEP_SUMMARY"
    else
      echo "::error::Poussée refusée pour $b."
      echec=1
    fi
  done < "$RETENUES"
  return "$echec"
}

case "${1:-}" in
  sortir | recevoir | controler | pousser) "$1" ;;
  *) echo "usage : pousser.sh sortir | recevoir | controler | pousser" >&2; exit 2 ;;
esac
