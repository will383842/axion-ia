#!/usr/bin/env bash
# Outils communs des tests de restauration `restore-{plausible-*,files,documents}-test-r2.sh`.
#
# À SOURCER après `backup-lib.sh` (qui fournit `s3`, `decrypt_aes`, `require_var`).
#
# Deux règles, parce que les journaux d'Actions du dépôt sont PUBLICS :
#   · on n'affiche que des comptes et des verdicts, jamais un nom de fichier, une clé ou un message
#     d'erreur brut (ceux de pg_restore et de ClickHouse recopient des lignes de données) ;
#   · R2 n'est QUE lu : `r2_lire` refuse toute autre commande.
#
# `DRILL_RESULTAT` (facultatif) : fichier où déposer `motif=…` ou `lignes=…` pour le compte rendu.

DRILL_AGE_MAX_HEURES="${DRILL_AGE_MAX_HEURES:-72}"
# Repris par le traitement des erreurs ; posé ici pour que `set -u` ne se déclenche pas avant.
DERNIERE_CLE=""
DERNIERE_TAILLE=0
# shellcheck disable=SC2034 # lue par le test ClickHouse
DERNIERE_EPOCH=0

_drill_resultat() {
  [ -n "${DRILL_RESULTAT:-}" ] && printf '%s\n' "$1" >>"${DRILL_RESULTAT}"
  return 0
}

# echec <motif> <message sans donnée>
echec() {
  echo "❌ $2"
  _drill_resultat "motif=$1"
  exit 1
}

# reussite <nombre vérifié> <message>
reussite() {
  _drill_resultat "lignes=$1"
  echo "✅ $2"
}

# Dossier de travail jetable, dans WORK. L'appelant pose son `trap`.
preparer_travail() {
  WORK="$(mktemp -d -t drill-XXXXXX)"
  chmod 700 "${WORK}"
}

# r2_lire <commande aws> : lecture seule, erreur réduite à son code (« AccessDenied », « 404 »…).
r2_lire() {
  case "$1 $2 ${3:-}" in
    "s3api list-objects-v2 "*) ;;
    "s3 cp s3://"*)
      case "$4" in s3://*) echo "Écriture R2 refusée" >&2; return 99 ;; esac
      ;;
    *) echo "Commande R2 refusée : lecture seule" >&2; return 99 ;;
  esac
  local rc=0 code
  s3 "$@" 2>"${WORK}/r2.err" || rc=$?
  if [ "${rc}" -ne 0 ]; then
    # Seulement le code d'aws : le reste du message peut citer un nom de fichier, même entre parenthèses.
    code="$(sed -nE 's/.*An error occurred (\([A-Za-z0-9]+\)) when calling.*/\1/p' "${WORK}/r2.err" | tail -1)"
    echo "   lecture R2 en échec, code ${rc} ${code}" >&2
  fi
  return "${rc}"
}

# r2_inventaire <bucket> <préfixe> → JSON [[clé, taille, etag, date], …] sur stdout ; vide = [].
r2_inventaire() {
  r2_lire s3api list-objects-v2 --bucket "$1" --prefix "$2" \
    --query 'Contents[].[Key,Size,ETag,LastModified]' --output json | jq -c '. // []'
}

# derniere_copie <préfixe/> <motif du nom> : pose DERNIERE_CLE, DERNIERE_TAILLE et DERNIERE_EPOCH.
derniere_copie() {
  local date_nom epoch age
  r2_inventaire "${R2_BUCKET_NAME}" "$1" >"${WORK}/inventaire.json" ||
    echec r2_illisible "Le stockage des sauvegardes n'a pas pu être lu"
  # shellcheck disable=SC2016 # `$re` est une variable de jq
  jq -r --arg re "$2" 'map(select(.[0] | split("/")[-1] | test($re))) | sort_by(.[0]) | last // empty | [.[1], .[0]] | @tsv' \
    "${WORK}/inventaire.json" >"${WORK}/derniere.tsv"
  [ -s "${WORK}/derniere.tsv" ] || echec copie_absente "Aucune copie quotidienne à tester"
  IFS=$'\t' read -r DERNIERE_TAILLE DERNIERE_CLE <"${WORK}/derniere.tsv"
  [ "${DERNIERE_TAILLE}" -gt 0 ] || echec copie_vide "La dernière copie pèse zéro octet"

  date_nom="$(printf '%s' "${DERNIERE_CLE##*/}" | grep -oE '[0-9]{8}-[0-9]{6}' | head -1)"
  epoch="$(date -u -d "${date_nom:0:8} ${date_nom:9:2}:${date_nom:11:2}:${date_nom:13:2}" +%s)"
  # shellcheck disable=SC2034 # lue par le test ClickHouse
  DERNIERE_EPOCH="${epoch}"
  age=$((($(date +%s) - epoch) / 3600))
  echo "   dernière copie : $((DERNIERE_TAILLE / 1024 / 1024)) Mo, ${age} h"
  [ "${age}" -le "${DRILL_AGE_MAX_HEURES}" ] ||
    echec copie_perimee "La dernière copie a plus de ${DRILL_AGE_MAX_HEURES} h"
}

# exiger_place <octets> : refuse de commencer plutôt que de remplir le disque du runner.
exiger_place() {
  local libre
  libre="$(df -PB1 "${WORK}" | awk 'NR==2 {print $4}')"
  echo "   place libre : $((libre / 1024 / 1024 / 1024)) Go, demandée : $(($1 / 1024 / 1024)) Mo"
  [ "${libre}" -ge "$1" ] || echec disque_insuffisant "Pas assez de place sur la machine de test"
}

# lire_copie : la dernière copie, déchiffrée et décompressée, sur stdout. Toujours en flux.
# À appeler sous `pipefail` : une phrase secrète fausse ou une copie coupée y fait échouer le tuyau.
lire_copie() {
  r2_lire s3 cp "s3://${R2_BUCKET_NAME}/${DERNIERE_CLE}" - --only-show-errors |
    decrypt_aes 2>/dev/null | gzip -dc 2>/dev/null
}

copie_illisible() {
  echec copie_illisible "Copie illisible : coupée, abîmée, ou phrase secrète différente"
}
