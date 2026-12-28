#!/usr/bin/env bash
# Prépare l'accès SSH d'un job au serveur, sous le nom « serveur ». Même modèle que les autres workflows : clé posée
# en 600, clé d'hôte relevée au lancement. Variables : HETZNER_SSH_KEY, HOTE. Rien n'est affiché.
# Le job retire la clé dans une dernière étape `if: always()`.
set -euo pipefail

[ -n "${HETZNER_SSH_KEY:-}" ] || { echo "::error::secret HETZNER_SSH_KEY absent."; exit 1; }
[[ "${HOTE:-}" =~ ^[A-Za-z0-9.:-]+$ ]] || {
  echo "::error::adresse du serveur absente : poser le secret HETZNER_HOST (ou la variable de dépôt VPS_HOST)."
  exit 1
}
echo "::add-mask::$HOTE"
umask 077
mkdir -p ~/.ssh
printf '%s\n' "$HETZNER_SSH_KEY" >~/.ssh/id_rsa
chmod 600 ~/.ssh/id_rsa
ssh-keyscan -H -T 8 "$HOTE" >>~/.ssh/known_hosts 2>/dev/null || true
[ -s ~/.ssh/known_hosts ] || { echo "::error::clé d'hôte du serveur illisible."; exit 1; }
printf 'Host serveur\n  HostName %s\n  User root\n  BatchMode yes\n  ConnectTimeout 15\n  ServerAliveInterval 10\n  LogLevel ERROR\n' \
  "$HOTE" >>~/.ssh/config
ssh serveur true || { echo "::error::connexion SSH impossible."; exit 1; }
echo "Accès au serveur prêt."
