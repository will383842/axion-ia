#!/usr/bin/env bash
# Test de restauration des PIÈCES LÉGALES : la copie du compartiment verrouillé vaut-elle l'original ?
#
# `backup-documents-r2.sh` copie `documents/`, `supports/` et `emargement/` vers
# `<R2_BUCKET_IMMUTABLE>/files_documents/<même clé>`, sans jamais remplacer : une pièce régénérée est
# déposée à côté, sous `<clé>.__e<empreinte>`. Ces copies ne sont pas chiffrées par nous.
#
# Deux contrôles : TOUTE pièce de la source a une copie (inventaires), et 20 pièces tirées au sort sont
# téléchargées des deux côtés et comparées octet pour octet (SHA-256).
#
# Variables : R2_*, R2_BUCKET_IMMUTABLE.
set -euo pipefail

ICI="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=scripts/backup-lib.sh
source "${ICI}/backup-lib.sh"
# shellcheck source=scripts/restore-drill-lib.sh
source "${ICI}/restore-drill-lib.sh"
for v in R2_ACCESS_KEY_ID R2_SECRET_ACCESS_KEY R2_ENDPOINT R2_BUCKET_NAME R2_BUCKET_IMMUTABLE; do
  require_var "$v"
done
[ "${R2_BUCKET_IMMUTABLE}" != "${R2_BUCKET_NAME}" ] ||
  echec destination_identique_a_la_source "Copie et source sont dans le même compartiment"

# Liste du miroir (un test vérifie qu'elles restent identiques).
PREFIXES=(documents supports emargement)
ECHANTILLON=20
# Le miroir passe une fois par jour : une pièce plus jeune peut ne pas encore être copiée.
DELAI_MIROIR_HEURES=48

preparer_travail
trap 'rm -rf "${WORK}"' EXIT
LIMITE="$(date -u -d "-${DELAI_MIROIR_HEURES} hours" +%Y-%m-%dT%H:%M:%S)"

echo "── 1/2 · toute pièce a-t-elle sa copie ?"
: >"${WORK}/tirage.tsv"
TOTAL=0
MANQUANTES=0
for p in "${PREFIXES[@]}"; do
  { r2_inventaire "${R2_BUCKET_NAME}" "${p}/" >"${WORK}/source.json" &&
    r2_inventaire "${R2_BUCKET_IMMUTABLE}" "files_documents/${p}/" >"${WORK}/copie-${p}.json"; } ||
    echec r2_illisible "La source ou le compartiment verrouillé n'a pas pu être lu"
  # Une ligne par pièce : présence de la copie, empreinte au format du miroir, clé.
  # shellcheck disable=SC2016 # variables de jq
  jq -r --arg limite "${LIMITE}" --slurpfile copie "${WORK}/copie-${p}.json" '
    ($copie[0] | map({(.[0]): true}) | add // {}) as $la
    | .[] | select(.[1] > 0 and (.[0] | endswith("/") | not) and .[3][0:19] < $limite)
    | [(if $la["files_documents/" + .[0]] then 1 else 0 end), (.[2] | gsub("[^A-Za-z0-9]"; "")), .[0]]
    | @tsv' "${WORK}/source.json" >"${WORK}/pieces.tsv"
  vides="$(jq '[.[] | select(.[1] == 0 and (.[0] | endswith("/") | not))] | length' "${WORK}/source.json")"
  n="$(wc -l <"${WORK}/pieces.tsv")"
  m="$(grep -c '^0' "${WORK}/pieces.tsv" || true)"
  echo "   ${p} : ${n} pièce(s), ${m} sans copie"
  [ "${vides}" -eq 0 ] || echo "::warning::${vides} pièce(s) de zéro octet à la source"
  TOTAL=$((TOTAL + n))
  MANQUANTES=$((MANQUANTES + m))
  # Rang au hasard dans chaque préfixe : les petits ne sont pas noyés par le plus gros.
  shuf "${WORK}/pieces.tsv" | awk -v p="${p}" '{print NR "\t" p "\t" $0}' >>"${WORK}/tirage.tsv"
done
[ "${TOTAL}" -gt 0 ] || echec source_vide "Aucune pièce légale de plus de ${DELAI_MIROIR_HEURES} h à la source"
[ "${MANQUANTES}" -eq 0 ] || echec copie_absente "${MANQUANTES} pièce(s) légale(s) sans copie"

echo "── 2/2 · comparaison de l'échantillon"
sort -n "${WORK}/tirage.tsv" | awk -v n="${ECHANTILLON}" 'NR <= n' >"${WORK}/choix.tsv"
empreinte() { # <bucket> <clé>
  r2_lire s3 cp "s3://$1/$2" "${WORK}/piece" --only-show-errors >/dev/null || return 1
  sha256sum <"${WORK}/piece"
  rm -f "${WORK}/piece"
}
IDENTIQUES=0
VERSIONS=0
DIFFERENTES=0
while IFS=$'\t' read -r _ p _ etag cle; do
  a="$(empreinte "${R2_BUCKET_NAME}" "${cle}")" || echec r2_illisible "Une pièce source est illisible"
  b="$(empreinte "${R2_BUCKET_IMMUTABLE}" "files_documents/${cle}")" ||
    echec copie_illisible "Une copie est illisible"
  if [ "${a}" != "${b}" ]; then
    # Pièce régénérée : la version courante est à côté, sous son empreinte.
    version="files_documents/${cle}.__e${etag}"
    # shellcheck disable=SC2016 # variable de jq
    if jq -e --arg v "${version}" 'any(.[]; .[0] == $v)' "${WORK}/copie-${p}.json" >/dev/null; then
      b="$(empreinte "${R2_BUCKET_IMMUTABLE}" "${version}")" ||
        echec copie_illisible "Une copie est illisible"
      VERSIONS=$((VERSIONS + 1))
    fi
  fi
  if [ "${a}" = "${b}" ]; then IDENTIQUES=$((IDENTIQUES + 1)); else DIFFERENTES=$((DIFFERENTES + 1)); fi
done <"${WORK}/choix.tsv"
echo "   ${IDENTIQUES} identique(s) dont ${VERSIONS} comparée(s) à une version, ${DIFFERENTES} différente(s)"
[ "${DIFFERENTES}" -eq 0 ] || echec copie_differente "${DIFFERENTES} copie(s) ne valent pas l'original"
reussite "${IDENTIQUES}" "Pièces légales : ${TOTAL} copiées, ${IDENTIQUES} comparées et identiques"
