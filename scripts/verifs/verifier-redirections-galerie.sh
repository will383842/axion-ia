#!/usr/bin/env bash
# G9-3 : vérifie, après mise en ligne, que chaque doublon redirige en UN saut (301)
# vers la fiche juste, que la cible répond 200 sans redirection, et qu'aucune URL n'est en 404.
# Usage : scripts/verifs/verifier-redirections-galerie.sh [BASE_URL]
# Lit les paires dans src/lib/galerie/redirections-g9-3.ts (source -> cible).
set -u
BASE="${1:-https://axion-ia.com}"
FICHIER="$(dirname "$0")/../../src/lib/galerie/redirections-g9-3.ts"
ok=0; ko=0

# Paires : tous les slugs entre guillemets du premier objet, lus deux par deux (source, cible)
# (robuste au formatage Prettier : une ou deux lignes par entrée).
mapfile -t PAIRES < <(awk '/REDIRECTIONS_DOUBLONS/ {on=1} /RENOMMAGES_SLUG/ {on=0}
  on { while (match($0, /"axion-ia-[a-z0-9-]+"/)) { v=substr($0, RSTART+1, RLENGTH-2); $0=substr($0, RSTART+RLENGTH);
    if (src=="") src=v; else { print src " " v; src="" } } }' "$FICHIER")

echo "Paires lues : ${#PAIRES[@]} (attendu : 53)"
if [ "${#PAIRES[@]}" -ne 53 ]; then echo "ERREUR : nombre de paires inattendu, vérification interrompue" >&2; exit 1; fi

verifier_redirection() { # url attendu
  local out code loc
  out=$(curl -m 15 -s -o /dev/null -w '%{http_code} %{redirect_url}' "$1")
  code=${out%% *}; loc=${out#* }
  if [ "$code" = "301" ] && [ "$loc" = "$BASE$2" ]; then ok=$((ok+1)); else ko=$((ko+1)); echo "KO $1 -> $code $loc (attendu 301 $BASE$2)"; fi
}

for p in "${PAIRES[@]}"; do
  s=${p% *}; c=${p#* }
  verifier_redirection "$BASE/fr/galerie/$s" "/fr/galerie/$c"
  verifier_redirection "$BASE/galerie/$s" "/fr/galerie/$c"
  verifier_redirection "$BASE/en/gallery/$s" "/fr/galerie/$c"
  verifier_redirection "$BASE/fr/galerie/$s/telecharger" "/fr/galerie/$c/telecharger"
done

for c in $(printf '%s\n' "${PAIRES[@]}" | awk '{print $2}' | sort -u); do
  code=$(curl -m 15 -s -o /dev/null -w '%{http_code}' "$BASE/fr/galerie/$c")
  if [ "$code" = "200" ]; then ok=$((ok+1)); else ko=$((ko+1)); echo "KO cible $c -> $code (attendu 200)"; fi
done

echo "OK : $ok / KO : $ko"
[ "$ko" -eq 0 ]
