#!/usr/bin/env bash
# Test de restauration des PIÈCES LÉGALES : la copie du compartiment verrouillé vaut-elle l'original ?
#
# `backup-documents-r2.sh` copie `documents/`, `supports/` et `emargement/` vers
# `<R2_BUCKET_IMMUTABLE>/files_documents/<même clé>`, sans jamais remplacer : une pièce régénérée est
# déposée à côté, sous `<clé>.__e<empreinte>`. Ces copies ne sont pas chiffrées par nous.
#
# Trois contrôles :
#   1. TOUTE pièce de la source a une copie (inventaires) ;
#   2. une pièce dont l'empreinte R2 n'est ni celle de la copie ni celle d'une version déposée à côté est
#      comparée OBLIGATOIREMENT à la copie (SHA-256). L'empreinte seule ne condamne pas : une copie en
#      plusieurs parties en change ;
#   3. 20 autres pièces tirées au sort sont comparées de la même façon.
# Si le temps manque pour finir le point 2, le test échoue (`verification_incomplete`).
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
# En dessous de la limite du job (900 s), pour rendre un motif précis.
COMPARAISON_MAX_S="${DRILL_COMPARAISON_MAX_S:-600}"

preparer_travail
trap 'rm -rf "${WORK}"' EXIT
LIMITE="$(date -u -d "-${DELAI_MIROIR_HEURES} hours" +%Y-%m-%dT%H:%M:%S)"

echo "── 1/3 · toute pièce a-t-elle sa copie ?"
: >"${WORK}/tirage.tsv"
TOTAL=0
MANQUANTES=0
: >"${WORK}/douteuses.tsv"
for p in "${PREFIXES[@]}"; do
  { r2_inventaire "${R2_BUCKET_NAME}" "${p}/" >"${WORK}/source.json" &&
    r2_inventaire "${R2_BUCKET_IMMUTABLE}" "files_documents/${p}/" >"${WORK}/copie-${p}.json"; } ||
    echec r2_illisible "La source ou le compartiment verrouillé n'a pas pu être lu"
  # Une ligne par pièce : état, empreinte au format du miroir, clé.
  # État : 0 sans copie, 1 version courante copiée, 2 version courante introuvable d'après l'empreinte.
  # shellcheck disable=SC2016 # variables de jq
  jq -r --arg limite "${LIMITE}" --slurpfile copie "${WORK}/copie-${p}.json" '
    def empreinte: .[2] | gsub("[^A-Za-z0-9]"; "");
    ($copie[0] | map({key: .[0], value: empreinte}) | from_entries) as $la
    | .[] | select(.[1] > 0 and (.[0] | endswith("/") | not) and .[3][0:19] < $limite)
    | empreinte as $e | ("files_documents/" + .[0]) as $c
    | [(if $la[$c] == null then 0 elif $la[$c] == $e or $la[$c + ".__e" + $e] != null then 1 else 2 end), $e, .[0]]
    | @tsv' "${WORK}/source.json" >"${WORK}/pieces.tsv"
  vides="$(jq '[.[] | select(.[1] == 0 and (.[0] | endswith("/") | not))] | length' "${WORK}/source.json")"
  n="$(wc -l <"${WORK}/pieces.tsv")"
  m="$(grep -c '^0' "${WORK}/pieces.tsv" || true)"
  d="$(grep -c '^2' "${WORK}/pieces.tsv" || true)"
  echo "   ${p} : ${n} pièce(s), ${m} sans copie, ${d} à vérifier"
  # Toute convention, facture ou attestation y passe : vide, c'est la source qui a un problème.
  [ "${p}" != documents ] || [ "${n}" -gt 0 ] ||
    echec source_vide "Aucune pièce de plus de ${DELAI_MIROIR_HEURES} h dans documents/ à la source"
  [ "${vides}" -eq 0 ] || echo "::warning::${vides} pièce(s) de zéro octet à la source"
  TOTAL=$((TOTAL + n))
  MANQUANTES=$((MANQUANTES + m))
  # Rang au hasard dans chaque préfixe : les petits ne sont pas noyés par le plus gros.
  shuf "${WORK}/pieces.tsv" | awk -v p="${p}" '/^1/ {print ++i "\t" p "\t" $0}' >>"${WORK}/tirage.tsv"
  grep '^2' "${WORK}/pieces.tsv" >>"${WORK}/douteuses.tsv" || true
done
[ "${MANQUANTES}" -eq 0 ] || echec copie_absente "${MANQUANTES} pièce(s) légale(s) sans copie"

empreinte() { # <bucket> <clé>
  r2_lire s3 cp "s3://$1/$2" "${WORK}/piece" --only-show-errors >/dev/null || return 1
  sha256sum <"${WORK}/piece"
  rm -f "${WORK}/piece"
}

echo "── 2/3 · pièces dont la version courante semble manquer"
DOUTEUSES="$(wc -l <"${WORK}/douteuses.tsv")"
VERIFIEES=0
DEBUT="${SECONDS}"
while IFS=$'\t' read -r _ _ cle; do
  [ "$((SECONDS - DEBUT))" -lt "${COMPARAISON_MAX_S}" ] ||
    echec verification_incomplete "Temps écoulé : ${VERIFIEES} pièce(s) vérifiée(s) sur ${DOUTEUSES}"
  a="$(empreinte "${R2_BUCKET_NAME}" "${cle}")" || echec r2_illisible "Une pièce source est illisible"
  b="$(empreinte "${R2_BUCKET_IMMUTABLE}" "files_documents/${cle}")" ||
    echec copie_illisible "Une copie est illisible"
  [ "${a}" = "${b}" ] ||
    echec copie_differente "La version courante d'une pièce n'a pas été copiée"
  VERIFIEES=$((VERIFIEES + 1))
done <"${WORK}/douteuses.tsv"
echo "   ${VERIFIEES} vérifiée(s) sur ${DOUTEUSES}, toutes identiques"

echo "── 3/3 · comparaison de l'échantillon"
sort -n "${WORK}/tirage.tsv" | awk -v n="${ECHANTILLON}" 'NR <= n' >"${WORK}/choix.tsv"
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
COMPAREES=$((IDENTIQUES + VERIFIEES))
reussite "${COMPAREES}" "Pièces légales : ${TOTAL} copiées, ${COMPAREES} comparées et identiques"
