#!/usr/bin/env bash
# Version de PostgreSQL des essais de restauration : le client est de la même version majeure que le
# serveur. Un `pg_restore` 17 ou plus envoie `SET transaction_timeout`, qu'un serveur 16 refuse.
# À SOURCER. La production et les copies (`postgres:16-alpine`) sont en 16 : la valeur est ici seule.

PG_MAJEURE=16

# verifier_versions_postgres <url> : affiche les versions de `pg_restore`, `psql` et du serveur ;
# rend 1 avec un message si un outil manque, si une version est illisible ou si les majeures diffèrent. N'écrit pas l'URL.
verifier_versions_postgres() {
  local outil client serveur manquants=""
  local aide="À la main : utiliser le client de l'image postgres:${PG_MAJEURE}-alpine."
  for outil in psql pg_restore; do
    command -v "${outil}" >/dev/null 2>&1 || manquants="${manquants} ${outil}"
  done
  if [ -n "${manquants}" ]; then
    echo "❌ Commande absente :${manquants}. ${aide}" >&2
    return 1
  fi
  serveur="$(psql "$1" -tAc 'SHOW server_version_num' 2>/dev/null || true)"
  if ! [[ "${serveur}" =~ ^[0-9]{5,6}$ ]]; then
    echo "❌ Version du serveur PostgreSQL illisible : base d'essai injoignable ?" >&2
    return 1
  fi
  serveur=$((serveur / 10000))
  for outil in pg_restore psql; do
    client="$("${outil}" --version 2>/dev/null | sed -nE 's/^.*\(PostgreSQL\) ([0-9]+).*$/\1/p' || true)"
    echo "  version majeure : client ${outil} ${client:-illisible}, serveur ${serveur}"
    if [ "${client}" != "${serveur}" ]; then
      echo "❌ Le client ${outil} (${client:-illisible}) et le serveur (${serveur}) n'ont pas la même version majeure de PostgreSQL : essai arrêté. Attendu : ${PG_MAJEURE}. ${aide}" >&2
      return 1
    fi
  done
}
