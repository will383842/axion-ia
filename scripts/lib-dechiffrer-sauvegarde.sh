#!/usr/bin/env bash
# Rotation de la phrase de sauvegarde : lire les archives chiffrées avec la phrase précédente.
#
# À SOURCER par tout script qui DÉCHIFFRE une sauvegarde. Le chiffrement n'utilise jamais ce fichier.
#
# `choisir_phrase_sauvegarde <fichier>` (l'archive chiffrée, ou au moins ses 4 premiers Ko) pose
# PHRASE_SAUVEGARDE_VAR : le NOM de la variable à donner à openssl (`-pass env:NOM`).
#   · BACKUP_ENCRYPTION_PASSPHRASE_PRECEDENTE absente ou vide : rien n'est essayé ni écrit ;
#   · sinon la phrase courante puis la précédente, à 100 000 itérations puis au défaut d'openssl ; la
#     bonne est celle qui donne un début de gzip (toutes les sauvegardes sont compressées) ;
#   · aucune ne convient : on garde la courante, et le déchiffrement échoue chez l'appelant.
# Ne retourne jamais d'erreur et n'écrit jamais une valeur.

choisir_phrase_sauvegarde() {
  PHRASE_SAUVEGARDE_VAR=BACKUP_ENCRYPTION_PASSPHRASE
  [ -n "${BACKUP_ENCRYPTION_PASSPHRASE_PRECEDENTE:-}" ] || return 0
  export BACKUP_ENCRYPTION_PASSPHRASE BACKUP_ENCRYPTION_PASSPHRASE_PRECEDENTE

  local nom iter magique
  for nom in BACKUP_ENCRYPTION_PASSPHRASE BACKUP_ENCRYPTION_PASSPHRASE_PRECEDENTE; do
    for iter in "-iter 100000" ""; do
      # La fin est coupée : openssl sort en erreur, seuls les premiers octets comptent.
      # shellcheck disable=SC2086
      magique="$(head -c 4096 "$1" |
        openssl enc -d -aes-256-cbc -pbkdf2 -salt ${iter} -pass "env:${nom}" 2>/dev/null |
        head -c 3 | od -An -tx1 | tr -d ' \n')" || true
      [ "${magique}" = "1f8b08" ] || continue
      # shellcheck disable=SC2034 # lue par le script qui source ce fichier
      PHRASE_SAUVEGARDE_VAR="${nom}"
      if [ "${nom}" = BACKUP_ENCRYPTION_PASSPHRASE ]; then
        echo "  sauvegarde lue avec la phrase courante" >&2
      else
        echo "  sauvegarde lue avec la phrase précédente" >&2
      fi
      return 0
    done
  done
  echo "  ni la phrase courante ni la phrase précédente n'ouvrent cette archive" >&2
}

# `signaler_phrase_precedente [préfixe]` : à appeler après `choisir_phrase_sauvegarde`, sur la DERNIÈRE
# copie seulement. Si seule la phrase précédente l'ouvre, le serveur chiffre peut-être encore avec
# l'ancienne : avertissement et message Telegram (`notify_telegram` de l'appelant), sans échec (normal la
# première nuit). Rien pour une archive choisie à la main. Tout sort sur stderr : stdout peut porter les données.
signaler_phrase_precedente() {
  [ "${PHRASE_SAUVEGARDE_VAR:-}" = BACKUP_ENCRYPTION_PASSPHRASE_PRECEDENTE ] || return 0
  [ -z "${DRILL_ARCHIVE:-}" ] || return 0
  local texte="copie récente encore chiffrée avec la phrase précédente"
  echo "::warning::${texte}" >&2
  if declare -F notify_telegram >/dev/null; then
    notify_telegram "${1:-}${texte}" "🟠" >&2 || true
  fi
}

# `archive_choisie_valide <composant>` : DRILL_ARCHIVE (archive demandée à la main) désigne-t-elle bien
# une archive de ce composant ? Ex. composant « postgres » : postgres/monthly/<nom>.enc.
archive_choisie_valide() {
  [[ "${DRILL_ARCHIVE:-}" =~ ^$1(/[a-z]+)?/[A-Za-z0-9._-]+\.enc$ ]]
}
