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
# est public : un fichier ajouté puis retiré y reste lisible), fichiers ordinaires seulement (ni lien symbolique, ni
# sous-module, ni fichier caché, ni consigne d'agent), commits signés du robot de CE run et sans en-tête en plus, ni clé
# ni jeton, ni requête ni nombre du dossier privé (fuite-dossier.mjs), branche encore absente du dépôt.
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
# Classes [a-z] et [0-9] des contrôles : les octets, jamais les règles d'une langue.
export LC_ALL=C

PAQUET="$RUNNER_TEMP/livraison.bundle"
ZONE="$RUNNER_TEMP/poussee"
# Requêtes et nombres du dossier privé, pris par le runner dans SA copie (hors de portée de l'agent). Jamais affichés.
TERMES="$RUNNER_TEMP/termes-dossier.json"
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
  local rc=0 code marque tout i termes
  : "${SEO_EQUIPE_JETON:?}" "${GITHUB_OUTPUT:?}"
  # Posé AVANT tout : un paquet perdu en route, ou une étape coupée par son délai, rend le job « pousser » rouge, jamais
  # muet. La dernière valeur écrite gagne.
  echo "livraison=oui" >> "$GITHUB_OUTPUT"
  # Le paquet scellé s'affiche dans un journal public : un jeton court se devinerait hors ligne.
  [ "${#SEO_EQUIPE_JETON}" -ge 32 ] || non "Jeton de moins de 32 caractères"
  env -u SEO_EQUIPE_JETON bash "$RACINE/scripts/seo-equipe/agent-confine.sh" paquet "$PAQUET" || rc=$?
  if [ "$rc" = "3" ]; then
    echo "livraison=aucune" >> "$GITHUB_OUTPUT"
    echo "Aucune branche de l'équipe : rien à livrer."
    return 0
  fi
  [ "$rc" = "0" ] || non "Paquet de l'agent non sorti"
  # Première ligne : les termes du dossier ; la suite : le paquet. Le job « pousser » n'a pas à lire le dossier.
  termes="$(jq -c 'if type != "object" then error("objet attendu") else {
    q: [paths(strings) as $p | select(any($p[] | strings; test("requete|query"; "i"))) | getpath($p)] | unique,
    n: [.. | numbers | select(tostring | gsub("[^0-9]"; "") | length >= 3)] | unique} end' \
    "$RUNNER_TEMP/dossier-resume.json" 2>/dev/null | gzip -9n | base64 -w0)" && [ -n "$termes" ] ||
    non "Dossier illisible, contrôle de fuite impossible"
  code="$({ printf '%s\n' "$termes"; cat -- "$PAQUET"; } | "${AES[@]}" -e 2>/dev/null | od -An -v -tx1 | tr -d ' \n' | tr '0-9a-f' 'a-p')" && [ -n "$code" ] ||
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
  local tout code marque clair="$RUNNER_TEMP/livraison-claire"
  : "${SEO_EQUIPE_JETON:?}"
  rm -f -- "$PAQUET" "$TERMES"
  tout="${PAQUET_1:-}${PAQUET_2:-}${PAQUET_3:-}${PAQUET_4:-}"
  [ "${#tout}" -gt 64 ] && [ "$((${#tout} % 2))" = "0" ] && [ -z "${tout//[a-p]/}" ] || non "Paquet absent ou illisible"
  code="${tout:0:${#tout}-64}"
  marque="$(sceau "$code")"
  [ "${#marque}" = "64" ] && [ "$marque" = "${tout: -64}" ] || non "Paquet altéré, d'un autre run ou d'un autre jeton"
  printf '%s' "$code" | tr 'a-p' '0-9a-f' | perl -0777 -ne 'print pack("H*", $_)' |
    "${AES[@]}" -d > "$clair" 2>/dev/null || { rm -f -- "$clair"; non "Paquet non déchiffré"; }
  if ! head -n 1 -- "$clair" | base64 -d 2>/dev/null | gzip -dc > "$TERMES" 2>/dev/null ||
    ! tail -n +2 -- "$clair" > "$PAQUET"; then
    rm -f -- "$clair" "$TERMES" "$PAQUET"
    non "Paquet illisible"
  fi
  rm -f -- "$clair"
  echo "Paquet reçu."
}

g() { git -C "$ZONE" -c core.hooksPath=/dev/null -c core.quotePath=true "$@"; }

# Une branche. Rend 0 si elle peut partir, sinon écrit le motif (jamais un nom ou un chemin non validé).
juger() {
  local ref="$1" quoi="$2" b="$3" fusions c texte="$RUNNER_TEMP/historique" messages="$RUNNER_TEMP/messages" rc=0
  refuse() { echo "::error::$quoi : $1, elle n'est pas poussée."; return 1; }
  g merge-base refs/base "$ref" >/dev/null 2>&1 || { refuse "aucun ancêtre commun avec main"; return 1; }
  # Une fusion peut annuler sans bruit ce que main vient de poser, et l'agent n'a aucune raison d'en faire.
  fusions="$(g rev-list --count --merges "refs/base..$ref" 2>/dev/null)" || { refuse "historique illisible"; return 1; }
  [ "$fusions" = "0" ] || { refuse "commit de fusion dans l'historique"; return 1; }
  # Commit BRUT : `git log` ne montre ni un en-tête en plus, ni ce qui suit un octet nul, et un en-tête « encoding » lui
  # fait lire autre chose que ce qui sera public. Quatre lignes exactes, au nom du robot de ce run (étape « outils »).
  : > "$messages"
  while read -r c; do
    g cat-file commit "$c" 2>/dev/null | perl -0777 -ne '
      my $qui = qr/robot-seo-equipe <robot-seo-equipe-$ENV{GITHUB_RUN_ID}-[0-9]+\@users\.noreply\.github\.com> [0-9]+ [+-][0-9]{4}/;
      /\Atree [0-9a-f]{40}\nparent [0-9a-f]{40}\nauthor $qui\ncommitter $qui\n\n([^\0]*)\z/ or exit 1;
      print "$1\n"' >> "$messages" || { refuse "commit non conforme (auteur ou en-tête inattendu)"; return 1; }
  done < <(g rev-list "refs/base..$ref" 2>/dev/null)
  # Ces textes agissent sur GitHub : CI sautée, ticket fermé, personne prévenue.
  if grep -aqiE '\[(skip ci|ci skip|no ci|skip actions|actions skip)\]|^skip-checks:|(clos|fix|resolv)(e|es|ed|s)?:? +[^ ]*(#|/issues/)[0-9]|(^|[^[:alnum:]._-])@[[:alnum:]]' "$messages"; then
    refuse "message de commit qui agirait sur GitHub (CI sautée, ticket fermé ou mention)"
    return 1
  fi
  # Modes : un lien symbolique ou un sous-module sous src/ passerait la liste des chemins. main n'a que du 100644.
  if ! g log --format= --raw --no-abbrev --no-renames "refs/base..$ref" 2>/dev/null |
    awk '/^:/ && $2 != "100644" && $2 != "000000" { mal = 1 } END { exit mal }'; then
    refuse "fichier non ordinaire (lien, sous-module ou exécutable) dans l'historique"
    return 1
  fi
  # Historique linéaire : les fichiers de CHAQUE commit couvrent aussi le diff net. Un nom hors ASCII ou avec un saut
  # de ligne sort entre guillemets (core.quotePath) : la liste blanche le refuse. Aucun fichier = refus.
  if ! g log --format= --name-only --no-renames "refs/base..$ref" > "$texte" 2>/dev/null; then
    rm -f -- "$texte"
    refuse "historique illisible"
    return 1
  fi
  (cd "$RACINE" && node --import tsx scripts/ci/seo-correcteur-chemins.ts) < "$texte" >/dev/null 2>&1 || rc=$?
  # Fichier caché (.gitattributes masque un diff à la relecture, .npmrc…), consigne lue par les sessions Claude, ou code
  # exécuté au démarrage du site ; journee-ia.* complète le dossier déjà interdit.
  grep -qiE '(^|/)(\.|(claude|agents)[^/]*\.md$|(instrumentation|env|proxy|middleware|journee-ia)[^/]*\.[a-z]+$)' "$texte" && rc=1
  rm -f -- "$texte"
  [ "$rc" = "0" ] || { refuse "chemin interdit (ou aucun fichier) dans l'historique"; return 1; }
  if ! g log -p -U0 --format= --text --no-ext-diff --no-textconv --no-renames "refs/base..$ref" > "$texte" 2>/dev/null; then
    rm -f -- "$texte"
    refuse "historique illisible"
    return 1
  fi
  grep -aqE 'sk-ant-[A-Za-z0-9_-]{40,}|gh[oprsu]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,}' "$texte" "$messages" || rc=$?
  if [ "$rc" != "1" ]; then
    rm -f -- "$texte" "$messages"
    refuse "valeur qui ressemble à une clé ou à un jeton dans l'historique"
    return 1
  fi
  rc=0
  node "$RACINE/scripts/seo-equipe/fuite-dossier.mjs" "$TERMES" "$messages" "$texte" "$b" >/dev/null 2>&1 || rc=$?
  rm -f -- "$texte" "$messages"
  # Le nom de la branche peut être la requête : il n'est pas affiché.
  [ "$rc" = "0" ] || { echo "::error::Une branche reprend une requête ou un nombre du dossier privé, ou n'a pas pu être contrôlée : elle n'est pas poussée."; return 1; }
}

controler() {
  local ref b n=0 rang=0
  : "${GITHUB_WORKSPACE:?}"
  rm -rf -- "$ZONE"
  rm -f -- "$RETENUES" "$REFUS"
  : > "$RETENUES"
  [ -f "$PAQUET" ] && [ ! -L "$PAQUET" ] || non "Paquet absent"
  jq -e '(.q | type) == "array" and (.n | type) == "array"' "$TERMES" >/dev/null 2>&1 || non "Termes du dossier absents"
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
    rang=$((rang + 1))
    b="${ref#refs/depot/}"
    if ! [[ "$b" =~ $RE_BRANCHE ]] || [ "${#b}" -gt 80 ]; then
      echo "::error::Nom de branche non conforme (seo-equipe/<semaine>-<chantier>) : elle n'est pas poussée."
      : > "$REFUS"
      continue
    fi
    juger "$ref" "Branche n° $rang" "$b" || { : > "$REFUS"; continue; }
    if [ "$n" -ge "$BRANCHES_MAX" ]; then
      echo "::error::Plus de $BRANCHES_MAX branches : la n° $rang n'est pas poussée."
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
    # Bail à attente vide : la branche est CRÉÉE ou rien ; apparue entre-temps, elle n'est pas avancée.
    if GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=http.extraheader GIT_CONFIG_VALUE_0="AUTHORIZATION: basic $auth" \
      g push -q "--force-with-lease=refs/heads/$b:" "$depot" "$sha:refs/heads/$b" 2>/dev/null; then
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
