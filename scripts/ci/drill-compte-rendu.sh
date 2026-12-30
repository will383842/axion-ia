#!/usr/bin/env bash
# Lance un test de restauration et enregistre son résultat pour la console (« Alertes ops »).
#
# Usage : drill-compte-rendu.sh <composant> <étiquette> <référence> <limite en s> <commande…>
#
# La console lit la table `restore_drills`. Le runner n'a aucun accès à la base : il envoie un compte
# rendu signé (HMAC, `BACKUP_INGEST_SECRET`) à `POST /api/internal/backups/drills`, par
# `report_restore_drill` de `backup-lib.sh`, comme les tests Postgres, Secrets et DocuSeal. Cette fonction
# n'envoie rien quand le run ne vient pas de `main`.
set -euo pipefail

export COMPONENT="$1" COMPONENT_LABEL="$2"
REF="$3" LIMITE="$4"
shift 4
DRILL_RESULTAT="$(mktemp)"
TEMOIN="$(mktemp)"
export DRILL_RESULTAT
trap 'rm -f "${DRILL_RESULTAT}" "${TEMOIN}"' EXIT
export FAIL_COUNT_DIR="${FAIL_COUNT_DIR:-${RUNNER_TEMP:-/tmp}}"
# shellcheck source=scripts/backup-lib.sh
source "$(dirname "$0")/../backup-lib.sh"

# `report_restore_drill` avale toute erreur d'envoi (`|| true`). Sans témoin, un compte rendu refusé
# laisserait la console sur « aucun test réussi » pendant que le run est vert.
curl() {
  command curl "$@" || { case "$*" in */backups/drills*) echo refus >"${TEMOIN}" ;; esac; return 1; }
}

# Dit dans le message qu'il ne s'agit pas de la dernière copie.
CHOIX="${DRILL_ARCHIVE:+, archive choisie à la main}"
DEBUT=$(date +%s)
RC=0
# La limite est plus courte que celle du job : un job coupé par GitHub n'enverrait aucun compte rendu.
timeout -k 30 "${LIMITE}" "$@" || RC=$?
DUREE=$(($(date +%s) - DEBUT))
lire() { sed -n "s/^$1=//p" "${DRILL_RESULTAT}" | tail -1; }

if [ "${RC}" -eq 0 ]; then
  LIGNES="$(lire lignes)"
  report_restore_drill passed "${LIGNES:-null}" "${DUREE}" r2 "${REF}"
  notify_telegram "✅ Test de restauration mensuel réussi (${DUREE}s${CHOIX})" "🟢"
else
  MOTIF="$(lire motif)"
  case "${RC}" in 124 | 137) MOTIF=delai_depasse ;; esac
  report_restore_drill failed null "${DUREE}" r2 "${REF}" "${MOTIF:-restore_rc_${RC}}"
  notify_telegram "Test de restauration mensuel en ÉCHEC (${MOTIF:-code ${RC}}${CHOIX})" "🔴"
fi
if [ -s "${TEMOIN}" ] || [ -z "${BACKUP_INGEST_SECRET:-}" ] || [ -z "${BACKUP_REPORT_URL:-}" ]; then
  echo "::warning::Résultat non enregistré dans la console : elle gardera l'ancien état de ce test"
fi
exit "${RC}"
