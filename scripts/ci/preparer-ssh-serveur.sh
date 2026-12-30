#!/usr/bin/env bash
# Prépare l'accès SSH d'un job au serveur, sous le nom « serveur ». Même modèle que les autres workflows : clé posée
# en 600, clé d'hôte relevée au lancement. Variables : HETZNER_SSH_KEY, HOTE. Rien n'est affiché.
# Obligatoire, EMPREINTE_HOTE (« SHA256:… », celle de `ssh-keygen -lf`, variable de dépôt EMPREINTE_HOTE_SSH) : seule
# la clé d'hôte qui porte cette empreinte est retenue ; aucune, refus. Absente : refus, avant toute connexion.
# Le job retire la clé dans une dernière étape `if: always()`.
set -euo pipefail

[ -n "${HETZNER_SSH_KEY:-}" ] || { echo "::error::secret HETZNER_SSH_KEY absent."; exit 1; }
[[ "${HOTE:-}" =~ ^[A-Za-z0-9.:-]+$ ]] || {
  echo "::error::adresse du serveur absente : poser le secret HETZNER_HOST."
  exit 1
}
echo "::add-mask::$HOTE"
[ -n "${EMPREINTE_HOTE:-}" ] || { echo "::error::variable EMPREINTE_HOTE_SSH absente."; exit 1; }
[[ "$EMPREINTE_HOTE" =~ ^SHA256:[A-Za-z0-9+/]{43}$ ]] || { echo "::error::empreinte attendue mal formée."; exit 1; }
umask 077
mkdir -p ~/.ssh
printf '%s\n' "$HETZNER_SSH_KEY" >~/.ssh/id_rsa
chmod 600 ~/.ssh/id_rsa
cles="$(ssh-keyscan -H -T 8 "$HOTE" 2>/dev/null | grep -v '^#' || true)"
[ -n "$cles" ] || { echo "::error::clé d'hôte du serveur illisible."; exit 1; }
retenues=""
while read -r cle; do
  empreinte="$(ssh-keygen -lf - <<<"$cle" 2>/dev/null | cut -d ' ' -f 2 || true)"
  if [ "$empreinte" = "$EMPREINTE_HOTE" ]; then retenues+="$cle"$'\n'; fi
done <<<"$cles"
[ -n "$retenues" ] || { echo "::error::la clé d'hôte du serveur n'est pas celle attendue."; exit 1; }
cles="${retenues%$'\n'}"
echo "Clé d'hôte : conforme à l'empreinte attendue."
printf '%s\n' "$cles" >>~/.ssh/known_hosts
printf 'Host serveur\n  HostName %s\n  User root\n  BatchMode yes\n  ConnectTimeout 15\n  ServerAliveInterval 10\n  LogLevel ERROR\n' \
  "$HOTE" >>~/.ssh/config
ssh serveur true || { echo "::error::connexion SSH impossible."; exit 1; }
echo "Accès au serveur prêt."
