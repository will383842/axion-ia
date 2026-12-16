#!/usr/bin/env bash
# Équipe SEO (secours API) — confinement de l'agent `claude -p`.
#
# L'agent tourne dans le MÊME job que les étapes qui tiennent SEO_EQUIPE_JETON. Sans confinement il aurait
# l'uid du runner : il pourrait écrire dans le dépôt de travail, dans le store pnpm, dans GITHUB_ENV ou GITHUB_PATH
# (donc agir sur les étapes suivantes), lire RUNNER_TEMP (dossier, rapport) ou lancer docker. Il tourne donc sous
# un utilisateur dédié, sans sudo, docker, adm, lxd, cron ni at, avec sa propre copie du dépôt.
#
#   agent-confine.sh preparer <dossier_resume>   crée le compte, ferme RUNNER_TEMP, copie le dépôt, entree/ sortie/
#   agent-confine.sh verifier                    FERMÉ PAR DÉFAUT : toute écriture ou lecture possible = échec
#   agent-confine.sh nettoyer [destination]      tue tout, verrouille le compte, relit le rapport SOUS l'uid agent
#
# Dépôt public : aucun secret, aucun montant, jamais `set -x`. Le script tourne sous l'uid du runner et appelle
# `sudo -n` pour ce qui exige root ; rien n'est lu dans un dossier de l'agent sans passer par son uid.
set -uo pipefail

U="agent-seo"
# Seul point réglable (les essais de vitest pointent un faux home) ; le workflow ne le pose jamais.
HOME_AGENT="${AGENT_CONFINE_HOME:-/home/agent-seo}"
DEPOT="$HOME_AGENT/depot"
ENTREE="$HOME_AGENT/entree"
SORTIE="$HOME_AGENT/sortie"
COMME_AGENT=(sudo -n -u "$U" -H --)

ko() {
  echo "::error::Confinement : $*"
  ECHEC=1
}

# L'agent peut-il écrire quelque part sous $1 ? (profondeur $2, vide = tout ; liens ignorés)
# Chemin absent : on teste le premier ancêtre existant, où l'agent pourrait le créer.
agent_peut_ecrire() {
  local p="$1" prof="${2:-}" o
  local args=(-writable ! -type l -print -quit)
  while [ ! -e "$p" ] && [ ! -L "$p" ] && [ "$p" != / ] && [ "$p" != . ]; do
    p="$(dirname "$p")"
    prof=0
  done
  [ -n "$prof" ] && args=(-maxdepth "$prof" "${args[@]}")
  o="$("${COMME_AGENT[@]}" /usr/bin/find -H "$p" "${args[@]}" 2>/dev/null)"
  [ -n "$o" ]
}

refus_planificateur() {
  # cron / at : le compte est refusé (liste noire) ou absent d'une liste blanche existante.
  local s="$1"
  if [ -e "/etc/$s.allow" ]; then
    ! grep -qx "$U" "/etc/$s.allow" 2>/dev/null
  else
    grep -qx "$U" "/etc/$s.deny" 2>/dev/null
  fi
}

preparer() {
  local dossier="${1:-}" s
  if [ -z "$dossier" ] || [ -L "$dossier" ] || [ ! -f "$dossier" ]; then
    echo "::error::preparer : dossier résumé absent ou non régulier."
    return 1
  fi
  if [ -z "${RUNNER_TEMP:-}" ] || [ -z "${GITHUB_WORKSPACE:-}" ]; then
    echo "::error::preparer : RUNNER_TEMP ou GITHUB_WORKSPACE absent."
    return 1
  fi
  if ! id -u "$U" >/dev/null 2>&1; then
    sudo -n useradd --create-home --home-dir "$HOME_AGENT" --shell /bin/bash --user-group "$U" || return 1
  fi
  # Aucun groupe supplémentaire (docker, sudo, adm, lxd…), même si le compte existait déjà.
  sudo -n usermod -G "" "$U" || return 1
  for s in cron at; do
    grep -qx "$U" "/etc/$s.deny" 2>/dev/null || printf '%s\n' "$U" | sudo -n tee -a "/etc/$s.deny" >/dev/null || return 1
  done
  sudo -n crontab -r -u "$U" >/dev/null 2>&1
  chmod 700 "$RUNNER_TEMP" || return 1
  sudo -n chmod 700 "$HOME_AGENT" || return 1
  sudo -n rm -rf --one-file-system -- "$DEPOT" "$ENTREE" "$SORTIE" || return 1
  # Copie « cp -a » : de NOUVEAUX inodes. Un lien dur vers le store pnpm du runner laisserait l'agent le modifier.
  sudo -n install -d -m 700 -o "$U" -g "$U" "$DEPOT" "$ENTREE" "$SORTIE" || return 1
  sudo -n cp -a "$GITHUB_WORKSPACE/." "$DEPOT/" || return 1
  sudo -n chown -R "$U:$U" "$DEPOT" || return 1
  sudo -n chmod 700 "$DEPOT" || return 1
  sudo -n install -m 600 -o "$U" -g "$U" "$dossier" "$ENTREE/dossier-resume.json" || return 1
  # Les images de runner laissent parfois le cache d'outils inscriptible par tous.
  if [ -d /opt/hostedtoolcache ]; then
    sudo -n chmod -R go-w /opt/hostedtoolcache || return 1
  fi
  # Dossiers du PATH du runner (et /usr/local/bin, lu par l'agent) : l'image en laisse d'inscriptibles par tous.
  local d IFS_AVANT="$IFS"
  IFS=':'
  for d in $PATH /usr/local/bin; do
    [ -d "$d" ] || continue
    sudo -n find -H "$d" -maxdepth 1 ! -type l -perm /022 -exec chmod go-w {} + >/dev/null 2>&1
  done
  IFS="$IFS_AVANT"
  echo "Confinement préparé."
}

verifier() {
  ECHEC=0
  local p d g agent_path node_bin claude_abs store uid_agent s
  if ! id -u "$U" >/dev/null 2>&1; then
    ko "compte $U absent."
    return 1
  fi
  if ! uid_agent="$("${COMME_AGENT[@]}" /usr/bin/id -u 2>/dev/null)" || [ -z "$uid_agent" ]; then
    ko "aucune commande ne se lance sous $U (sonde aveugle : échec)."
    return 1
  fi
  if [ "$uid_agent" = "0" ] || [ "$uid_agent" = "$EUID" ]; then
    ko "l'agent a le même uid que le runner ou root."
    return 1
  fi
  for p in RUNNER_TEMP GITHUB_WORKSPACE GITHUB_ENV HOME; do
    if [ -z "${!p:-}" ]; then
      ko "variable $p absente : écritures non contrôlables."
      return 1
    fi
  done

  # Contrôle positif : la sonde d'écriture doit voir ce que l'agent PEUT écrire, sinon elle est aveugle.
  agent_peut_ecrire "$SORTIE" 0 || ko "sonde d'écriture aveugle (sortie/ de l'agent non vue inscriptible)."

  # Ce que l'agent ne doit pas pouvoir modifier : tout ce que les étapes suivantes exécutent ou lisent.
  local cibles=("$GITHUB_WORKSPACE" "$RUNNER_TEMP" "$(dirname "$GITHUB_ENV")" "$GITHUB_ENV" "$HOME")
  for p in "${cibles[@]}"; do
    agent_peut_ecrire "$p" && ko "l'agent peut écrire dans une zone du runner (workspace, RUNNER_TEMP, GITHUB_ENV ou HOME)."
  done
  store="$(cd "$GITHUB_WORKSPACE" 2>/dev/null && pnpm store path 2>/dev/null)"
  if [ -z "$store" ]; then
    ko "store pnpm introuvable : contrôle impossible."
  else
    agent_peut_ecrire "$store" && ko "l'agent peut écrire dans le store pnpm."
  fi
  [ -e /opt/hostedtoolcache ] && agent_peut_ecrire /opt/hostedtoolcache && ko "l'agent peut écrire dans /opt/hostedtoolcache."
  local IFS_AVANT="$IFS"
  IFS=':'
  for d in $PATH; do
    [ -n "$d" ] || continue
    [ -d "$d" ] || continue
    agent_peut_ecrire "$d" 1 && ko "l'agent peut écrire dans un dossier du PATH du runner : $d"
  done
  IFS="$IFS_AVANT"

  # Lecture de RUNNER_TEMP : dossier résumé, rapport, jeton éventuel.
  "${COMME_AGENT[@]}" /usr/bin/test -r "$RUNNER_TEMP" && ko "l'agent peut lire RUNNER_TEMP."
  "${COMME_AGENT[@]}" /usr/bin/test -x "$RUNNER_TEMP" && ko "l'agent peut traverser RUNNER_TEMP."
  "${COMME_AGENT[@]}" /usr/bin/ls -- "$RUNNER_TEMP" >/dev/null 2>&1 && ko "l'agent peut lister RUNNER_TEMP."

  # Fuite d'environnement (les deux variables de cache d'outils viennent de /etc/environment, sans valeur secrète) : une variable canari et aucun nom sensible ne doivent passer au compte.
  local env_vu fuites
  env_vu="$(AXION_CANARI_CONFINEMENT=fuite "${COMME_AGENT[@]}" /usr/bin/env 2>/dev/null)" || ko "env sous $U impossible."
  fuites="$(printf '%s\n' "$env_vu" | grep -Eo '^(AXION_CANARI|GITHUB_|RUNNER_|ACTIONS_|SEO_EQUIPE|ANTHROPIC|PLAFOND)[A-Za-z0-9_]*' |
    grep -vxE 'RUNNER_TOOL_CACHE|ACTIONS_RUNNER_ACTION_ARCHIVE_CACHE' | tr '\n' ' ')"
  if [ -n "$fuites" ]; then
    ko "l'environnement du runner fuit vers l'agent (noms seulement) : $fuites"
  fi

  # Groupes, docker, sudo, cron, at.
  for g in $(id -nG "$U" 2>/dev/null); do
    case "$g" in
      docker | sudo | adm | lxd | admin | wheel | root) ko "l'agent est dans le groupe $g." ;;
    esac
  done
  "${COMME_AGENT[@]}" /usr/bin/test -w /var/run/docker.sock && ko "l'agent écrit sur la socket docker."
  if command -v docker >/dev/null 2>&1; then
    "${COMME_AGENT[@]}" /usr/bin/timeout 20 "$(command -v docker)" info >/dev/null 2>&1 && ko "docker répond à l'agent."
  fi
  "${COMME_AGENT[@]}" /usr/bin/timeout 10 /usr/bin/sudo -n true >/dev/null 2>&1 && ko "sudo -n fonctionne pour l'agent."
  for s in cron at; do
    refus_planificateur "$s" || ko "$s n'est pas refusé à l'agent."
  done

  # Les outils doivent se lancer pour l'agent (sinon le passage échouerait après coup, en dépense).
  node_bin="$(dirname "$(command -v node 2>/dev/null || echo /nonexistent/node)")"
  claude_abs="$(command -v claude 2>/dev/null || true)"
  agent_path="$node_bin:/usr/local/bin:/usr/bin:/bin"
  for p in node git pnpm; do
    "${COMME_AGENT[@]}" /usr/bin/timeout 60 /usr/bin/env -C "$DEPOT" PATH="$agent_path" "$p" --version >/dev/null 2>&1 ||
      ko "$p ne se lance pas sous $U."
  done
  if [ -z "$claude_abs" ]; then
    ko "claude introuvable."
  else
    "${COMME_AGENT[@]}" /usr/bin/timeout 60 /usr/bin/env -C "$DEPOT" PATH="$agent_path" CLAUDE_CODE_SUBPROCESS_ENV_SCRUB=1 "$claude_abs" --version >/dev/null 2>&1 ||
      ko "claude ne se lance pas sous $U."
  fi

  if [ "$ECHEC" = "0" ]; then
    echo "Confinement vérifié."
    return 0
  fi
  return 1
}

# Efface le contenu d'un dossier de l'agent (dossier résumé) sans suivre de lien.
vider() {
  sudo -n find "$1" -mindepth 1 -delete >/dev/null 2>&1 || true
}

nettoyer() {
  local dest="${1:-}" i reste=1 rc
  if ! id -u "$U" >/dev/null 2>&1; then
    if [ -z "$dest" ]; then
      echo "Aucun compte $U : rien à nettoyer."
      return 0
    fi
    echo "::error::Aucun compte $U : pas de rapport à relire."
    return 1
  fi
  [ -n "$dest" ] && rm -f -- "$dest"
  for i in 1 2 3 4 5 6 7 8 9 10; do
    sudo -n pkill -9 -u "$U" >/dev/null 2>&1
    if ! pgrep -u "$U" >/dev/null 2>&1; then
      reste=0
      break
    fi
    sleep 0.3
  done
  sudo -n usermod -L "$U" >/dev/null 2>&1 || echo "::warning::Verrouillage du compte $U en échec."
  if [ "$reste" != "0" ]; then
    echo "::error::Des processus de $U survivent : rapport non lu."
    return 1
  fi
  if [ -n "$dest" ]; then
    # Lecture SOUS l'uid de l'agent : un lien vers un fichier du runner ne donnerait que ce que l'agent peut lire.
    # Fichier régulier seulement (ni lien, ni dossier, ni tube : le tube bloquerait), 200 001 octets au plus.
    ( umask 077; : > "$dest" ) || return 1
    "${COMME_AGENT[@]}" /usr/bin/timeout 10 /usr/bin/bash -c '
      [ -L "$1" ] && exit 3
      [ -L "$2" ] && exit 3
      [ -f "$2" ] || exit 4
      exec head -c 200001 -- "$2"' _ "$SORTIE" "$SORTIE/rapport.json" >"$dest" 2>/dev/null
    rc=$?
    if [ "$rc" != "0" ]; then
      rm -f -- "$dest"
      echo "::error::Rapport refusé ou illisible (lien, dossier, tube, absent ou trop lent)."
      vider "$ENTREE"
      return 1
    fi
  fi
  vider "$ENTREE"
  echo "Compte $U nettoyé et verrouillé."
  return 0
}

case "${1:-}" in
  preparer) shift; preparer "$@" ;;
  verifier) verifier ;;
  nettoyer) shift; nettoyer "$@" ;;
  *) echo "usage : agent-confine.sh preparer <dossier_resume> | verifier | nettoyer [destination]" >&2; exit 2 ;;
esac
exit $?
