#!/usr/bin/env bash
# lib-dechiffrer-sauvegarde.sh : déchiffrement d'une sauvegarde AES-256 avec repli
# sur la passphrase précédente (rotation de BACKUP_ENCRYPTION_PASSPHRASE).
#
# Usage (source) :
#   source "$(dirname "$0")/lib-dechiffrer-sauvegarde.sh"
#   dechiffrer_sauvegarde <entrée.enc> <sortie> [ordre_iter]
#
# - Essaie BACKUP_ENCRYPTION_PASSPHRASE puis BACKUP_ENCRYPTION_PASSPHRASE_PRECEDENTE
#   (seulement si non vide et différente de la courante).
# - Pour chacune : `-iter 100000` puis le défaut openssl (ou l'inverse si
#   ordre_iter vaut « defaut »).
# - La passphrase n'est jamais passée en argument : openssl lit la variable
#   d'environnement par son NOM (`-pass env:NOM`).
# - Succès seulement si les 2 premiers octets de la sortie valent 1f8b (gzip) :
#   une mauvaise passphrase passe parfois le contrôle de bourrage (1 fois sur 256).
# - Exporte DECHIFFREE_AVEC (courante|précédente). Retourne 1 si rien ne marche.

dechiffrer_sauvegarde() {
  local entree="${1:?entrée manquante}"
  local sortie="${2:?sortie manquante}"
  local ordre="${3:-100000}"
  local noms=("BACKUP_ENCRYPTION_PASSPHRASE")
  local etiquettes=("courante")
  local courante="${BACKUP_ENCRYPTION_PASSPHRASE:-}"
  local precedente="${BACKUP_ENCRYPTION_PASSPHRASE_PRECEDENTE:-}"

  if [ -n "${precedente}" ] && [ "${precedente}" != "${courante}" ]; then
    noms+=("BACKUP_ENCRYPTION_PASSPHRASE_PRECEDENTE")
    etiquettes+=("précédente")
  fi

  local iters
  if [ "${ordre}" = "defaut" ]; then
    iters=("defaut" "100000")
  else
    iters=("100000" "defaut")
  fi

  local i it magique
  for i in "${!noms[@]}"; do
    for it in "${iters[@]}"; do
      rm -f "${sortie}"
      if [ "${it}" = "defaut" ]; then
        openssl enc -d -aes-256-cbc -pbkdf2 -salt \
          -pass "env:${noms[$i]}" -in "${entree}" -out "${sortie}" 2>/dev/null || continue
      else
        openssl enc -d -aes-256-cbc -pbkdf2 -salt -iter "${it}" \
          -pass "env:${noms[$i]}" -in "${entree}" -out "${sortie}" 2>/dev/null || continue
      fi
      magique="$(od -An -tx1 -N2 "${sortie}" 2>/dev/null | tr -d ' \n')"
      if [ "${magique}" = "1f8b" ]; then
        DECHIFFREE_AVEC="${etiquettes[$i]}"
        export DECHIFFREE_AVEC
        if [ "${it}" = "defaut" ]; then
          echo "  déchiffrée avec la passphrase ${etiquettes[$i]} (itérations : défaut)" >&2
        else
          echo "  déchiffrée avec la passphrase ${etiquettes[$i]} (itérations : ${it})" >&2
        fi
        return 0
      fi
    done
  done

  rm -f "${sortie}"
  echo "  déchiffrement impossible : ni la passphrase courante ni la précédente ne conviennent" >&2
  return 1
}
