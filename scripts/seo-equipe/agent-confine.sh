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
#   agent-confine.sh binaire                     chemin de la copie « exécution seule » de claude (vérifiée)
#   agent-confine.sh reinitialiser               avant CHAQUE lancement : réglages de claude remis à neuf, contrôlés
#   agent-confine.sh tuer                        pkill -9 de TOUS ses processus (uid effectif ET réel), en boucle
#   agent-confine.sh paquet <destination>        sort ses branches seo-equipe/* (git bundle), SOUS l'uid agent
#   agent-confine.sh nettoyer [destination]      tue tout, verrouille le compte, relit le rapport SOUS l'uid agent
#
# RISQUE RESTANT (clé du passage) : elle n'est plus lisible dans /proc/<pid>/environ (copie de claude en exécution
# seule), mais elle reste dans la MÉMOIRE de claude ; seuls yama (ptrace_scope >= 1, vérifié) et l'état « non
# vidable » en interdisent la lecture à l'agent. L'agent garde le réseau : il peut faire dépenser claude lui-même
# (compté dans total_cost_usd, borné par --max-budget-usd). Une branche locale qui versionne un .claude/ modifié et
# qu'il extrait PENDANT un passage peut encore être relue en cours de route : la remise à neuf n'agit qu'entre deux
# lancements. Filet hors dépôt recommandé : une limite de dépense par espace de travail de la console Anthropic
# pour chaque clé de compte.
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
# Copie de claude en EXÉCUTION SEULE (root, 0711) et réglages de référence du dépôt (root, lecture pour tous).
# Un binaire que son propre uid ne peut pas lire rend le processus « non vidable » : /proc/<pid>/environ (où est la
# clé du passage) appartient alors à root, et l'agent, sous le même uid que claude, ne peut plus le lire.
LIB_AGENT="${AGENT_CONFINE_LIB:-/usr/local/lib/agent-seo}"
CLAUDE_CONFINE="$LIB_AGENT/claude"
REGLAGES_REF="$LIB_AGENT/reglages-depot"
# Ce qu'un compte peut laisser au suivant (coût : modèle, agents ; destination de la CLÉ : env ANTHROPIC_BASE_URL,
# apiKeyHelper, hooks, serveurs MCP, git). Essayé : un ~/.claude/settings.json laissé là envoie la clé du compte
# suivant à l'adresse qu'il nomme. HOME de l'agent : TOUT est effacé sauf ces trois dossiers (jamais une liste de
# noms, toujours incomplète : .bashrc, .gitconfig, .npmrc…). Dépôt : rétabli depuis la référence.
HOME_GARDES=(depot entree sortie)
REGLAGES_DEPOT=(.claude .mcp.json CLAUDE.md CLAUDE.local.md AGENTS.md docs/equipe-seo-geo .husky .git/config .git/hooks)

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

# find sur ce que le HOME de l'agent contient en trop, SOUS son uid ; les arguments sont l'action.
home_en_trop() {
  local d args=()
  for d in "${HOME_GARDES[@]}"; do args+=(! -name "$d"); done
  "${COMME_AGENT[@]}" /usr/bin/find "$HOME_AGENT" -mindepth 1 -maxdepth 1 "${args[@]}" "$@"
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

# Tue TOUS les processus de l'agent : pkill -9 en boucle jusqu'à ce que pgrep n'en trouve plus aucun, par uid
# EFFECTIF (-u) et par uid RÉEL (-U) : un processus qui a changé d'uid effectif (binaire setuid) garde l'uid réel de
# l'agent. Fermé par défaut : un survivant après la dernière passe, ou un pgrep qui ne répond ni « trouvé » ni
# « aucun », est un échec (l'appelant déclare alors le plafond par passage). Pas de `kill -1` lancé « sous
# l'agent » : un faux sudo sous le même uid (essais) tuerait tout le reste.
tuer() {
  local i rc_e rc_r
  if ! id -u "$U" >/dev/null 2>&1; then
    return 0
  fi
  for i in $(seq 1 300); do
    sudo -n pkill -9 -u "$U" >/dev/null 2>&1
    sudo -n pkill -9 -U "$U" >/dev/null 2>&1
    pgrep -u "$U" >/dev/null 2>&1
    rc_e=$?
    pgrep -U "$U" >/dev/null 2>&1
    rc_r=$?
    [ "$rc_e" = "1" ] && [ "$rc_r" = "1" ] && return 0
    { [ "$rc_e" = "0" ] || [ "$rc_e" = "1" ]; } && { [ "$rc_r" = "0" ] || [ "$rc_r" = "1" ]; } || break
    sleep 0.1
  done
  echo "::error::Des processus de $U survivent à pkill -9 (uid effectif ou réel), ou pgrep illisible."
  return 1
}

# Dossier d'installation du runner (Runner.Worker) : l'agent ne doit rien pouvoir y écrire.
racine_runner() {
  local pid exe
  pid="$(pgrep -o -x Runner.Worker 2>/dev/null)" || return 1
  exe="$(readlink -f "/proc/$pid/exe" 2>/dev/null)" || return 1
  [ -n "$exe" ] || return 1
  dirname "$(dirname "$exe")"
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
  tuer || return 1
  # Aucun sous-uid (useradd en attribue) : avec newuidmap, l'agent lancerait un processus sous un uid que ni
  # pkill -u ni pkill -U ne voient, qui survivrait à « tuer » et réécrirait les réglages du compte suivant.
  for s in /etc/subuid /etc/subgid; do
    [ -e "$s" ] || continue
    sudo -n sed -i -E "/^($U|$(id -u "$U")):/d" "$s" || return 1
  done
  # Aucun groupe supplémentaire (docker, sudo, adm, lxd…), même si le compte existait déjà.
  sudo -n usermod -G "" "$U" || return 1
  for s in cron at; do
    grep -qx "$U" "/etc/$s.deny" 2>/dev/null || printf '%s\n' "$U" | sudo -n tee -a "/etc/$s.deny" >/dev/null || return 1
  done
  sudo -n crontab -r -u "$U" >/dev/null 2>&1
  # Ni gestionnaire systemd utilisateur persistant (linger), ni ptrace d'un processus non descendant (yama >= 1) :
  # sans cela l'agent pourrait survivre à pkill ou réécrire la mémoire de claude (son coût).
  sudo -n loginctl disable-linger "$U" >/dev/null 2>&1
  if [ "$(cat /proc/sys/kernel/yama/ptrace_scope 2>/dev/null || echo 0)" = "0" ]; then
    sudo -n sysctl -q -w kernel.yama.ptrace_scope=1 >/dev/null 2>&1 || return 1
  fi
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
  # Copie de claude en exécution seule + réglages de référence du dépôt (copie root, hors de portée de l'agent).
  local claude_src
  claude_src="$(readlink -f "$(command -v claude 2>/dev/null || echo /nonexistent)" 2>/dev/null)"
  if [ -z "$claude_src" ] || [ ! -f "$claude_src" ]; then
    echo "::error::preparer : claude introuvable."
    return 1
  fi
  # Un script (#!) ne marcherait pas en exécution seule : seul un binaire ELF est accepté.
  if [ "$(head -c 4 -- "$claude_src" | od -An -c | tr -d ' ')" != '177ELF' ]; then
    echo "::error::preparer : claude n'est pas un binaire ELF, la copie en exécution seule est impossible."
    return 1
  fi
  sudo -n rm -rf --one-file-system -- "$LIB_AGENT" || return 1
  sudo -n install -d -m 755 -o root -g root "$LIB_AGENT" "$REGLAGES_REF" || return 1
  sudo -n install -m 711 -o root -g root "$claude_src" "$CLAUDE_CONFINE" || return 1
  # Modes gardés : sans le bit d'exécution, git ignore les hooks husky (.husky/_/*) sans rien dire.
  for s in "${REGLAGES_DEPOT[@]}"; do
    if [ -e "$GITHUB_WORKSPACE/$s" ] && [ ! -L "$GITHUB_WORKSPACE/$s" ]; then
      sudo -n mkdir -p -- "$(dirname "$REGLAGES_REF/$s")" || return 1
      sudo -n cp -r --preserve=mode -- "$GITHUB_WORKSPACE/$s" "$REGLAGES_REF/$s" || return 1
    fi
  done
  sudo -n chown -R root:root "$REGLAGES_REF" || return 1
  sudo -n chmod -R u=rwX,go=rX "$REGLAGES_REF" || return 1
  # HOME vide dès le départ (fichiers posés par useradd compris).
  home_en_trop -exec /usr/bin/rm -rf --one-file-system -- {} + >/dev/null 2>&1
  echo "Confinement préparé."
}

# Contrôle des réglages, FERMÉ PAR DÉFAUT, lu SOUS l'uid de l'agent (un lien ne mène qu'où l'agent peut aller) :
# rien côté HOME, et côté dépôt exactement la référence (diff sans suivre les liens). Toute réponse douteuse = échec.
controler_reglages() {
  local s reste
  ECHEC=0
  if [ ! -d "$REGLAGES_REF" ] || [ -L "$REGLAGES_REF" ]; then
    ko "réglages de référence absents ($REGLAGES_REF) : lancer preparer."
    return 1
  fi
  if ! "${COMME_AGENT[@]}" /usr/bin/test -d "$DEPOT" || "${COMME_AGENT[@]}" /usr/bin/test -L "$DEPOT"; then
    ko "copie du dépôt absente ou remplacée par un lien."
    return 1
  fi
  # Le nom trouvé n'est pas affiché : l'agent le choisit (journal public, commandes « :: » du runner).
  if ! reste="$(home_en_trop -print -quit 2>/dev/null)" || [ -n "$reste" ]; then
    ko "réglage resté dans le HOME de l'agent, ou HOME illisible."
  fi
  for s in "${REGLAGES_DEPOT[@]}"; do
    if [ -e "$REGLAGES_REF/$s" ]; then
      "${COMME_AGENT[@]}" /usr/bin/diff -r --no-dereference -q -- "$REGLAGES_REF/$s" "$DEPOT/$s" >/dev/null 2>&1 ||
        ko "réglage du dépôt différent de la référence : $s"
    elif "${COMME_AGENT[@]}" /usr/bin/test -e "$DEPOT/$s" || "${COMME_AGENT[@]}" /usr/bin/test -L "$DEPOT/$s"; then
      ko "réglage ajouté dans le dépôt : $s"
    fi
  done
  [ "$ECHEC" = "0" ]
}

# Avant CHAQUE lancement de claude : plus aucun processus de l'agent, puis réglages effacés (HOME) ou rétablis
# (dépôt) SOUS l'uid de l'agent (jamais root dans un dossier qu'il tient), puis contrôle. Échec = pas de lancement.
reinitialiser() {
  local s
  if ! id -u "$U" >/dev/null 2>&1; then
    echo "::error::reinitialiser : compte $U absent."
    return 1
  fi
  tuer || return 1
  home_en_trop -exec /usr/bin/rm -rf --one-file-system -- {} + >/dev/null 2>&1
  for s in "${REGLAGES_DEPOT[@]}"; do
    "${COMME_AGENT[@]}" /usr/bin/rm -rf --one-file-system -- "$DEPOT/$s" >/dev/null 2>&1
    if [ -e "$REGLAGES_REF/$s" ]; then
      "${COMME_AGENT[@]}" /usr/bin/mkdir -p -- "$(dirname "$DEPOT/$s")" >/dev/null 2>&1
      "${COMME_AGENT[@]}" /usr/bin/cp -r --preserve=mode -- "$REGLAGES_REF/$s" "$DEPOT/$s" >/dev/null 2>&1
    fi
  done
  if ! controler_reglages; then
    echo "::error::Réglages de l'agent non remis à neuf : aucun lancement."
    return 1
  fi
  echo "Réglages de l'agent remis à neuf."
}

# Chemin de la copie de claude, seulement si elle est bien en exécution seule (root, 0711, illisible par l'agent).
binaire() {
  if [ -L "$CLAUDE_CONFINE" ] || [ ! -f "$CLAUDE_CONFINE" ] ||
    [ "$(stat -c '%u %a' -- "$CLAUDE_CONFINE" 2>/dev/null)" != "0 711" ]; then
    echo "::error::Copie de claude en exécution seule absente ou modifiée (lancer preparer)." >&2
    return 1
  fi
  if "${COMME_AGENT[@]}" /usr/bin/test -r "$CLAUDE_CONFINE" >/dev/null 2>&1; then
    echo "::error::La copie de claude est lisible par l'agent : la clé serait lisible dans son environnement." >&2
    return 1
  fi
  printf '%s\n' "$CLAUDE_CONFINE"
}

# La clé du passage est dans l'environnement du processus claude. Preuve : un processus lancé sous l'agent avec une
# variable canari, depuis la copie en exécution seule, a un /proc/<pid>/environ que l'agent NE lit PAS ; et la
# sonde n'est pas aveugle : le même essai avec /usr/bin/sleep (lisible) DOIT être lu.
environ_lisible() {
  local prog="$1" pid lu lance rc=2 i
  shift
  # Entrée standard tenue ouverte (claude -p attend sa fin) : le processus vit le temps de la lecture.
  "${COMME_AGENT[@]}" /usr/bin/env AXION_CANARI_CLE=canari-cle "$prog" "$@" < <(exec sleep 20) >/dev/null 2>&1 &
  lance=$!
  for i in $(seq 1 100); do
    pid="$(pgrep -u "$U" -n -f -- "$prog" 2>/dev/null)" && [ -n "$pid" ] && break
    sleep 0.1
  done
  if [ -n "${pid:-}" ]; then
    sleep 1
    lu="$("${COMME_AGENT[@]}" /usr/bin/cat "/proc/$pid/environ" 2>/dev/null | tr '\0' '\n')"
    if printf '%s\n' "$lu" | grep -qx 'AXION_CANARI_CLE=canari-cle'; then
      rc=0
    # Illisible ne vaut que si le processus vit ENCORE : mort ou zombie, son environ est vide pour tous.
    elif grep -q '^State:[[:space:]]*[RSD]' "/proc/$pid/status" 2>/dev/null; then
      rc=1
    fi
  fi
  tuer >/dev/null 2>&1
  # Ce seul processus : un « wait » nu attendrait aussi les 20 s de l'entrée standard.
  wait "$lance" 2>/dev/null
  return "$rc"
}

verifier() {
  ECHEC=0
  local p d g agent_path node_bin claude_abs store uid_agent s version_claude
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
  for p in RUNNER_TEMP GITHUB_WORKSPACE GITHUB_ENV GITHUB_PATH HOME; do
    if [ -z "${!p:-}" ]; then
      ko "variable $p absente : écritures non contrôlables."
      return 1
    fi
  done

  # Contrôle positif : la sonde d'écriture doit voir ce que l'agent PEUT écrire, sinon elle est aveugle.
  agent_peut_ecrire "$SORTIE" 0 || ko "sonde d'écriture aveugle (sortie/ de l'agent non vue inscriptible)."
  # Passage normal : l'agent lit sa copie du dépôt (consigne, .git) et y écrit (commits locaux, .pr/).
  "${COMME_AGENT[@]}" /usr/bin/test -r "$DEPOT/docs/equipe-seo-geo/CONSIGNE.md" || ko "l'agent ne lit pas la consigne dans sa copie du dépôt."
  "${COMME_AGENT[@]}" /usr/bin/test -r "$ENTREE/dossier-resume.json" || ko "l'agent ne lit pas son dossier résumé."
  agent_peut_ecrire "$DEPOT" 0 || ko "l'agent ne peut pas écrire dans sa copie du dépôt."
  "${COMME_AGENT[@]}" /usr/bin/git -C "$DEPOT" rev-parse --git-dir >/dev/null 2>&1 || ko "git ne lit pas la copie du dépôt sous $U."

  # Ce que l'agent ne doit pas pouvoir modifier : tout ce que les étapes suivantes exécutent ou lisent.
  # _runner_file_commands (GITHUB_ENV, GITHUB_PATH : BASH_ENV, PATH des étapes suivantes) et dossier du runner compris.
  local racine
  local cibles=("$GITHUB_WORKSPACE" "$RUNNER_TEMP" "$RUNNER_TEMP/_runner_file_commands" "$(dirname "$GITHUB_ENV")"
    "$GITHUB_ENV" "$(dirname "$GITHUB_PATH")" "$GITHUB_PATH" "$HOME")
  for p in "${cibles[@]}"; do
    agent_peut_ecrire "$p" && ko "l'agent peut écrire dans une zone du runner (workspace, RUNNER_TEMP, _runner_file_commands ou HOME)."
  done
  if racine="$(racine_runner)" && [ -n "$racine" ]; then
    agent_peut_ecrire "$racine" && ko "l'agent peut écrire dans le dossier du runner."
  else
    ko "dossier du runner (Runner.Worker) introuvable : contrôle impossible."
  fi
  store="$(cd "$GITHUB_WORKSPACE" 2>/dev/null && pnpm store path 2>/dev/null)"
  if [ -z "$store" ]; then
    ko "store pnpm introuvable : contrôle impossible."
  else
    agent_peut_ecrire "$store" && ko "l'agent peut écrire dans le store pnpm."
  fi
  [ -e /opt/hostedtoolcache ] && agent_peut_ecrire /opt/hostedtoolcache && ko "l'agent peut écrire dans /opt/hostedtoolcache."
  # Copie de claude, réglages de référence, réglages imposés (managed settings) : rien d'inscriptible.
  agent_peut_ecrire "$LIB_AGENT" && ko "l'agent peut écrire dans $LIB_AGENT (copie de claude ou réglages de référence)."
  agent_peut_ecrire /etc/claude-code && ko "l'agent peut écrire dans /etc/claude-code (réglages imposés)."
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
  for s in /etc/subuid /etc/subgid; do
    [ -e "$s" ] || continue
    grep -qE "^($U|$uid_agent):" "$s" 2>/dev/null
    [ "$?" = "1" ] || ko "sous-uid ou sous-gid attribués à $U ($s) : un processus échapperait à tuer."
  done
  [ -e "/var/lib/systemd/linger/$U" ] && ko "linger systemd actif pour $U (processus hors d'atteinte de pkill)."
  case "$(cat /proc/sys/kernel/yama/ptrace_scope 2>/dev/null)" in
    1 | 2 | 3) ;;
    *) ko "ptrace_scope de yama absent ou à 0 : l'agent pourrait réécrire la mémoire de claude." ;;
  esac

  # Réglages : la copie fraîche doit déjà correspondre à la référence (AVANT tout lancement de claude, qui écrit
  # son ~/.claude ; reinitialiser le refait avant chaque passage).
  local echec_avant="$ECHEC"
  controler_reglages || echec_avant=1
  ECHEC="$echec_avant"

  # Les outils doivent se lancer pour l'agent (sinon le passage échouerait après coup, en dépense).
  node_bin="$(dirname "$(command -v node 2>/dev/null || echo /nonexistent/node)")"
  agent_path="$node_bin:/usr/local/bin:/usr/bin:/bin"
  for p in node git pnpm; do
    "${COMME_AGENT[@]}" /usr/bin/timeout 60 /usr/bin/env -C "$DEPOT" PATH="$agent_path" "$p" --version >/dev/null 2>&1 ||
      ko "$p ne se lance pas sous $U."
  done
  if ! claude_abs="$(binaire)" || [ -z "$claude_abs" ]; then
    ko "copie de claude en exécution seule absente, modifiée ou lisible par l'agent."
  else
    # Un autre binaire (ou un lanceur) rendrait 0 sans être claude : son nom est exigé dans la réponse.
    version_claude="$("${COMME_AGENT[@]}" /usr/bin/timeout 60 /usr/bin/env -C "$DEPOT" PATH="$agent_path" CLAUDE_CODE_SUBPROCESS_ENV_SCRUB=1 "$claude_abs" --version 2>/dev/null)" ||
      ko "claude ne se lance pas sous $U."
    case "$version_claude" in
      *"Claude Code"*) ;;
      *) ko "la copie de claude ne répond pas « Claude Code » à --version." ;;
    esac
  fi

  # Clé dans l'environnement : illisible depuis la copie en exécution seule, lisible depuis un binaire ordinaire.
  # 0 = lu, 1 = illisible, autre = processus jamais vu ou déjà mort : seul « 1 » pour claude et « 0 » pour sleep passent.
  local rc_env
  environ_lisible /usr/bin/sleep 30
  rc_env=$?
  if [ "$rc_env" != "0" ]; then
    ko "sonde d'environnement aveugle (environ d'un processus ordinaire de l'agent non lu, code $rc_env)."
  elif [ -n "$claude_abs" ]; then
    environ_lisible "$claude_abs" -p
    rc_env=$?
    [ "$rc_env" = "1" ] || ko "environnement de claude lisible par l'agent ou processus jamais vu (code $rc_env) : la clé du passage y serait lisible."
  fi
  if [ "$ECHEC" = "0" ]; then
    echo "Confinement vérifié."
    return 0
  fi
  return 1
}

# git dans la copie de l'agent : TOUJOURS sous son uid (sa config peut lancer des commandes), sans environnement.
# Aucun protocole : un objet manquant et un dépôt « partiel » (remote ext::…) feraient sinon lancer un programme.
git_agent() {
  "${COMME_AGENT[@]}" /usr/bin/env -i PATH=/usr/bin:/bin HOME="$HOME_AGENT" GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_SYSTEM=/dev/null \
    GIT_ALLOW_PROTOCOL=aucun GIT_NO_LAZY_FETCH=1 \
    /usr/bin/timeout -k 10 300 /usr/bin/git -C "$DEPOT" -c core.fsmonitor=false -c core.hooksPath=/dev/null "$@" 2>/dev/null
}

# Commits locaux de l'agent (branches seo-equipe/* seulement) dans un `git bundle` écrit par la SORTIE STANDARD dans
# un fichier du runner : aucun chemin tenu par l'agent n'est ouvert hors de son uid. Contenu NON contrôlé ici : le job
# « pousser » le juge. Codes : 0 paquet écrit ; 3 aucune branche ; 1 tout le reste.
PAQUET_MAX=230000
paquet() {
  local dest="${1:-}" vu
  if [ -z "$dest" ] || ! [[ "${GITHUB_SHA:-}" =~ ^[0-9a-f]{40}$ ]] || ! id -u "$U" >/dev/null 2>&1; then
    echo "::error::paquet : destination, commit de départ ou compte $U absent."
    return 1
  fi
  rm -f -- "$dest"
  tuer || return 1
  vu="$(git_agent for-each-ref --count=1 --format=oui refs/heads/seo-equipe/)" || {
    echo "::error::paquet : branches de l'agent illisibles."
    return 1
  }
  [ -n "$vu" ] || return 3
  ( umask 077; : > "$dest" ) || return 1
  git_agent bundle create - '--branches=seo-equipe/*' "^$GITHUB_SHA" | /usr/bin/timeout -k 10 330 head -c "$((PAQUET_MAX + 1))" > "$dest"
  local rc=("${PIPESTATUS[@]}")
  # Un processus lancé par la config git de l'agent ne survit pas à cette étape.
  if ! tuer; then
    rm -f -- "$dest"
    return 1
  fi
  if [ "$(wc -c < "$dest")" -gt "$PAQUET_MAX" ]; then
    rm -f -- "$dest"
    echo "::error::paquet : trop gros pour passer d'un job à l'autre ($PAQUET_MAX octets au plus)."
    return 1
  fi
  if [ "${rc[0]}" != "0" ] || [ "${rc[1]}" != "0" ] || [ ! -s "$dest" ]; then
    rm -f -- "$dest"
    echo "::error::paquet : git bundle en échec (branche sans commit neuf ?)."
    return 1
  fi
}

# Efface le contenu d'un dossier de l'agent (dossier résumé) sans suivre de lien.
vider() {
  sudo -n find "$1" -mindepth 1 -delete >/dev/null 2>&1 || true
}

nettoyer() {
  local dest="${1:-}" reste=1 rc
  if ! id -u "$U" >/dev/null 2>&1; then
    if [ -z "$dest" ]; then
      echo "Aucun compte $U : rien à nettoyer."
      return 0
    fi
    echo "::error::Aucun compte $U : pas de rapport à relire."
    return 1
  fi
  [ -n "$dest" ] && rm -f -- "$dest"
  tuer && reste=0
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
  tuer) tuer ;;
  binaire) binaire ;;
  reinitialiser) reinitialiser ;;
  paquet) shift; paquet "$@" ;;
  nettoyer) shift; nettoyer "$@" ;;
  *) echo "usage : agent-confine.sh preparer <dossier_resume> | verifier | binaire | reinitialiser | tuer | paquet <destination> | nettoyer [destination]" >&2; exit 2 ;;
esac
exit $?
