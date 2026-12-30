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

# shellcheck source=scripts/lib-dechiffrer-sauvegarde.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib-dechiffrer-sauvegarde.sh"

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
  local motif="$1" message="$2"
  # Posé par `lire_copie`, qui tourne souvent dans un tuyau : la vraie cause se dit ici.
  if [ -n "${WORK:-}" ] && [ -e "${WORK}/debut-rate" ]; then
    motif=r2_illisible message="lecture R2 en échec : le début de la copie n'a pas pu être lu"
  fi
  echo "❌ ${message}"
  _drill_resultat "motif=${motif}"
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

# Seulement le code d'aws : le reste du message peut citer un nom de fichier, même entre parenthèses.
_r2_code_erreur() {
  sed -nE 's/.*An error occurred (\([A-Za-z0-9]+\)) when calling.*/\1/p' "${WORK}/r2.err" 2>/dev/null | tail -1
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
    code="$(_r2_code_erreur)"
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
  local date_nom epoch age dossier="$1" motif="$2"
  # DRILL_ARCHIVE : une archive précise du même composant, sans limite d'âge.
  if [ -n "${DRILL_ARCHIVE:-}" ]; then
    archive_choisie_valide "${1%/daily/}" ||
      echec archive_refusee "L'archive demandée n'est pas une archive de ce composant"
    dossier="${DRILL_ARCHIVE%/*}/"
    motif='\.enc$'
  fi
  r2_inventaire "${R2_BUCKET_NAME}" "${dossier}" >"${WORK}/inventaire.json" ||
    echec r2_illisible "Le stockage des sauvegardes n'a pas pu être lu"
  # shellcheck disable=SC2016 # `$re` est une variable de jq
  jq -r --arg re "${motif}" --arg choix "${DRILL_ARCHIVE:-}" \
    'map(select((.[0] | split("/")[-1] | test($re)) and ($choix == "" or .[0] == $choix))) | sort_by(.[0]) | last // empty | [.[1], .[0]] | @tsv' \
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
  [ -n "${DRILL_ARCHIVE:-}" ] || [ "${age}" -le "${DRILL_AGE_MAX_HEURES}" ] ||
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
  if [ -n "${BACKUP_ENCRYPTION_PASSPHRASE_PRECEDENTE:-}" ]; then
    # Seul le début est téléchargé : la coupure du tuyau est voulue, donc un code d'erreur ne compte
    # que si les 4 Ko ne sont pas arrivés.
    local rc=0 lus
    r2_lire s3 cp "s3://${R2_BUCKET_NAME}/${DERNIERE_CLE}" - --only-show-errors 2>/dev/null |
      head -c 4096 >"${WORK}/debut.enc" || rc=$?
    lus="$(wc -c <"${WORK}/debut.enc")"
    if [ "${lus}" -eq 0 ] || { [ "${rc}" -ne 0 ] && [ "${lus}" -lt 4096 ]; }; then
      : >"${WORK}/debut-rate"
      # Le message de `r2_lire` a été tu ci-dessus : on ne redit que les codes.
      [ "${rc}" -eq 0 ] || echo "   lecture R2 en échec, code ${rc} $(_r2_code_erreur)" >&2
      return 1
    fi
    choisir_phrase_sauvegarde "${WORK}/debut.enc"
    signaler_phrase_precedente
  fi
  r2_lire s3 cp "s3://${R2_BUCKET_NAME}/${DERNIERE_CLE}" - --only-show-errors |
    decrypt_aes 2>/dev/null | gzip -dc 2>/dev/null
}

copie_illisible() {
  echec copie_illisible "Copie illisible : coupée, abîmée, ou phrase secrète différente"
}

# ─── Dire la cause sans rien révéler ─────────────────────────────────────────
# Un message d'erreur de base de données peut citer une ligne. On n'en garde qu'un code, et un nom
# d'objet ou un type n'est affiché que s'il figure dans les listes ci-dessous (schéma public de
# Plausible CE v3.0.1) : ce qui n'y est pas devient « hors liste ».
OBJETS_PUBLICS=" $(tr '\n' ' ' <<'LISTE'
acquisition_channel_paid_sources acquisition_channel_paid_sources_dict
acquisition_channel_source_category acquisition_channel_source_category_dict events events_v2
imported_browsers imported_custom_events imported_devices imported_entry_pages imported_exit_pages
imported_locations imported_operating_systems imported_pages imported_sources imported_visitors
ingest_counters location_data location_data_dict sessions sessions_v2 sessions_v2_backup
sessions_v2_tmp_versioned
api_keys check_stats_emails create_site_emails email_activation_codes email_verification_codes
enterprise_plans feedback_emails fun_with_flags_toggles funnel_steps funnels goals google_auth
guest_invitations guest_memberships help_scout_credentials help_scout_mappings intro_emails invitations
monthly_reports oban_jobs oban_peers plans plugins_api_tokens salts schema_migrations segments
sent_accept_traffic_until_notifications sent_monthly_reports sent_renewal_notifications
sent_weekly_reports setup_help_emails setup_success_emails shared_links shield_rules_country
shield_rules_hostname shield_rules_ip shield_rules_page site_imports site_memberships
site_user_preferences sites spike_notifications subscriptions team_invitations team_memberships
team_site_transfers teams totp_recovery_codes user_sessions users weekly_reports
LISTE
) "
TYPES_PUBLICS="|TABLE|TABLE DATA|DICTIONARY|VIEW|MATERIALIZED VIEW|INDEX|CONSTRAINT|FK CONSTRAINT|\
CHECK CONSTRAINT|DEFAULT|SEQUENCE|SEQUENCE SET|SEQUENCE OWNED BY|TRIGGER|FUNCTION|TYPE|EXTENSION|COMMENT|"

# objet_public <type> <nom> → « TABLE events_v2 », ou « hors liste » à la place de ce qui n'est pas connu.
objet_public() {
  local type="type hors liste" nom="(nom hors liste)"
  case "${TYPES_PUBLICS}" in *"|$1|"*) [ -n "$1" ] && type="$1" ;; esac
  [[ "$2" =~ ^[a-z0-9_]+$ ]] && [[ "${OBJETS_PUBLICS}" == *" $2 "* ]] && nom="$2"
  echo "${type} ${nom}"
}
