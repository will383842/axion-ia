#!/usr/bin/env bash
# Contrôle quotidien du serveur du site — LECTURE SEULE. Joué par .github/workflows/controle-serveur-site.yml
# (envoyé sur l'entrée standard, jamais copié sur le serveur).
#
# N'arrête rien, ne redémarre rien, n'installe rien, ne modifie rien. Seules écritures : son compte rendu (et, à la
# main seulement, la proposition de référence), dans son propre dossier 700. Aucune variable de conteneur n'est lue.
# Sortie standard (journal PUBLIC) : une seule ligne, sans aucun nom, port, chemin ni adresse :
#   « rien à signaler » | « N écarts, détail sur le serveur » | « référence absente, détail sur le serveur ».
#
# Référence : $DOSSIER/reference.txt, sur le serveur seulement, jamais dans le dépôt. Une ligne par élément attendu ;
# « * » permis (motif). Jamais créée par le contrôle : « bash -s -- proposer » écrit reference.proposee.txt, qu'une
# personne relit puis renomme. Les programmes suspects et les rubriques illisibles ne s'attendent jamais.
#
# CTRL_RACINE (préfixe des chemins lus) et CTRL_PAUSE : pour les essais seulement (vides sur le serveur).

set -u
umask 077
exec 4>&1 >/dev/null 2>&1

R="${CTRL_RACINE:-}"
[ -n "$R" ] || PATH=/usr/sbin:/usr/bin:/sbin:/bin
unset LD_PRELOAD LD_LIBRARY_PATH BASH_ENV
export LC_ALL=C PATH
MODE="${1:-controler}"
PAUSE=5
[[ "${CTRL_PAUSE:-}" =~ ^[0-9]$ ]] && PAUSE="$CTRL_PAUSE"
DOSSIER="$R/root/controle-serveur-site"
REFERENCE="$DOSSIER/reference.txt"
PROPOSEE="$DOSSIER/reference.proposee.txt"

dire() { printf '%s\n' "$1" >&4; }
impossible() { dire "contrôle impossible"; exit 2; }

[ "$MODE" = controler ] || [ "$MODE" = proposer ] || impossible
[ -n "$R" ] || [ "$(id -u)" = 0 ] || impossible
# Un outil absent viderait une rubrique sans bruit : refus d'emblée.
for outil in awk cat cut find grep head readlink realpath sed sha256sum sort stat tr; do
  command -v "$outil" || impossible
done
if [ -L "$DOSSIER" ] || ! mkdir -p "$DOSSIER" || ! chmod 700 "$DOSSIER"; then impossible; fi

# ── Relevé ───────────────────────────────────────────────────────────────────
# Une ligne par élément : « élément<TAB>précision facultative » (la précision ne sert qu'au compte rendu).
RELEVE=()
# « * » est remplacé aussi : un nom relevé qui en porte un deviendrait un motif dans la référence.
net() { local v="${1//[[:cntrl:]]/?}"; printf '%s' "${v//\*/?}"; }
noter() { RELEVE+=("$(net "$1")"$'\t'"$(net "${2:-}")"); }
illisible() { noter "illisible|$1"; }
empreinte() { sha256sum | cut -c1-16; }
suspect_chemin() {
  case "$1" in /tmp/* | /var/tmp/* | /dev/shm/* | /run/user/* | /run/lock/* | /memfd:*) return 0 ;; esac
  return 1
}

# Signale un script posé dans un dossier temporaire. Chemin ramené à sa forme simple : « //tmp », « /opt/../tmp ».
script_suspect() {
  local a="${1#file://}" cwd="$2" pid="$3"
  case "$a" in
    /proc/self/cwd/*) a="$cwd/${a#/proc/self/cwd/}" ;;
    /*) ;;
    *) a="$cwd/$a" ;;
  esac
  a=$(realpath -ms -- "$a") || a="$1"
  case "$a" in /var/run/*) a="${a#/var}" ;; /var/lock/*) a="/run${a#/var}" ;; esac
  if suspect_chemin "$a"; then noter "suspect|script d'un dossier temporaire|$a" "processus $pid"; fi
}

# Script exécuté par un interpréteur : le premier argument qui n'est ni une option, ni la valeur d'une option.
interprete() {
  local genre="$1" cwd="$2" pid="$3" arg valeur=non code valeurs
  shift 3
  case "$genre" in
    sh | bash | dash) code='^-[A-Za-z]*c[A-Za-z]*$' valeurs='^([-+][A-Za-z]*[oO]|--rcfile|--init-file)$' ;;
    python*) code='^-[A-Za-z]*c$' valeurs='^-[WX]$' ;;
    node) code='^(-e|-p|-pe|--eval|--print)$' valeurs='^(-r|--require|--import|--loader|--experimental-loader|-C|--conditions)$' ;;
    php*) code='^-r$' valeurs='^-[cd]$' ;;
    *) code='^-[A-Za-z]*[eE]$' valeurs='^-[IrC]$' ;;
  esac
  for arg in "$@"; do
    if [ "$valeur" = oui ]; then
      valeur=non
      [[ "$arg" != */* ]] || script_suspect "$arg" "$cwd" "$pid"
      continue
    fi
    [[ ! "$arg" =~ $code ]] || return 0
    if [[ "$arg" =~ $valeurs ]]; then valeur=oui; continue; fi
    case "$arg" in
      --require=* | --import=* | --loader=* | --experimental-loader=*) script_suspect "${arg#*=}" "$cwd" "$pid" ;;
      [-+]*) ;;
      *) script_suspect "$arg" "$cwd" "$pid"; return 0 ;;
    esac
  done
}

programmes() {
  local liste moi pid sid exe p fil apres vus=0 args cmd nom cwd
  liste=$(ps -eo pid=,sid=) || { illisible programmes; return; }
  moi=$(ps -o sid= -p "$$" | tr -d ' ')
  while read -r pid sid; do
    [[ "$pid" =~ ^[0-9]+$ ]] || continue
    [ "$sid" != "$moi" ] || continue
    p="$R/proc/$pid"
    args=()
    [ -r "$p/cmdline" ] && mapfile -d '' -t args <"$p/cmdline"
    if ! exe=$(readlink "$p/exe"); then
      # Fil principal terminé, autres fils actifs : le programme ne se lit plus que par eux.
      exe=""
      for fil in "$p"/task/*; do
        exe=$(readlink "$fil/exe") || continue
        [ -r "$fil/cmdline" ] && mapfile -d '' -t args <"$fil/cmdline"
        break
      done
      if [ -z "$exe" ]; then
        # Fils du noyau et zombies : ni programme ni ligne de commande. Disparu depuis le relevé : ignoré.
        [ "${#args[@]}" -eq 0 ] || [ ! -d "$p" ] || grep -q '^State:[[:space:]]*[ZX]' "$p/status" ||
          illisible "programme sans fichier lisible"
        continue
      fi
    fi
    if [[ "$exe" == /memfd:runc* ]]; then
      # runc passe quelques millisecondes par un fichier en mémoire : signalé s'il y reste, sinon on juge la suite.
      sleep "$PAUSE"
      apres=$(readlink "$p/exe") || continue
      exe="$apres"
      [ -r "$p/cmdline" ] && mapfile -d '' -t args <"$p/cmdline"
    fi
    vus=$((vus + 1))
    nom=$(head -n 1 "$p/comm")
    cmd="${args[*]:-}"
    if [[ "${nom,,} ${cmd,,}" =~ (xmrig|xmr-stak|minerd|cpuminer|kinsing|kdevtmpfsi|stratum\+(tcp|ssl)) ]]; then
      noter "suspect|programme de minage|$exe" "processus $pid"
    fi
    case "$exe" in
      *" (deleted)") noter "suspect|fichier effacé|$exe" "processus $pid"; continue ;;
    esac
    if suspect_chemin "$exe"; then
      noter "suspect|lancé d'un dossier temporaire|$exe" "processus $pid"
      continue
    fi
    # Un interpréteur ordinaire qui exécute un script posé dans un dossier temporaire.
    case "${exe##*/}" in
      sh | bash | dash | python* | perl* | ruby* | php* | node)
        cwd=$(readlink "$p/cwd") || cwd=""
        interprete "${exe##*/}" "$cwd" "$pid" "${args[@]:1}"
        ;;
    esac
    noter "programme|$exe" "processus $pid, $nom"
  done <<<"$liste"
  [ "$vus" -gt 0 ] || illisible programmes
}

# Vrai si l'adresse d'écoute est ouverte au-delà de la machine et des réseaux privés.
publique() {
  local a="${1%\%*}"
  a="${a#\[}"
  a="${a%\]}"
  a="${a%\%*}"
  case "${a#::ffff:}" in
    127.* | ::1 | 10.* | 192.168.* | 172.1[6-9].* | 172.2[0-9].* | 172.3[01].* | fe80:* | f[cd]??:*) return 1 ;;
  esac
  return 0
}

ports() {
  local proto option sortie local_ port
  for proto in tcp udp; do
    option="-Hltn"
    [ "$proto" = tcp ] || option="-Hlun"
    sortie=$(ss "$option") || { illisible "ports $proto"; continue; }
    [ "$proto" = tcp ] && [ -z "$sortie" ] && illisible "ports tcp"
    while read -r _ _ _ local_ _; do
      [ -n "$local_" ] || continue
      port="${local_##*:}"
      publique "${local_%:*}" || continue
      # Demande d'adresse au réseau (DHCP).
      [ "$proto" = udp ] && { [ "$port" = 68 ] || [ "$port" = 546 ]; } && continue
      noter "port|$proto|$port" "$local_"
    done <<<"$sortie"
  done
}

# Seuls le nom, l'image et les ports sont demandés : jamais la configuration, donc jamais les variables.
conteneurs() {
  local sortie nom image ports_ e proto adresse
  sortie=$(docker ps --format '{{.Names}};{{.Image}};{{.Ports}}') || { illisible conteneurs; return; }
  [ -n "$sortie" ] || { illisible conteneurs; return; }
  while IFS=';' read -r nom image ports_; do
    [ -n "$nom" ] || continue
    # Le suffixe horodaté de Coolify et l'étiquette de l'image changent à chaque mise en ligne.
    [[ "$nom" =~ ^(.+)-([0-9]{8}T[0-9]{6}|[0-9]{9,})$ ]] && nom="${BASH_REMATCH[1]}"
    image="${image%%@*}"
    [[ "${image##*/}" == *:* ]] && image="${image%:*}"
    [[ "$image" =~ ^[0-9a-f]{12,}$ ]] && image="sans-etiquette"
    noter "conteneur|$nom|$image"
    for e in ${ports_//,/ }; do
      case "$e" in *'->'*) ;; *) continue ;; esac
      proto="${e##*/}"
      adresse="${e%%->*}"
      publique "${adresse%:*}" || continue
      noter "port|$proto|${adresse##*:}" "publié par le conteneur $nom"
    done
  done <<<"$sortie"
}

foyers() { awk -F: 'NF > 5 { print $1 ":" ($6 == "" ? "/" : $6) }' "$R/etc/passwd" | sort -u; }

# Lignes actives d'une table de tâches : seule une empreinte est gardée (une ligne peut porter un secret).
table() {
  local f="$1" ligne n=0
  [ -e "$f" ] || return 0
  [ -r "$f" ] || { illisible "tâches"; return; }
  while IFS= read -r ligne || [ -n "$ligne" ]; do
    n=$((n + 1))
    [[ "$ligne" =~ ^[[:space:]]*(#|$) ]] && continue
    noter "tache|${f#"$R"}|$(empreinte <<<"$ligne")" "ligne $n"
  done <"$f"
}

fichier() {
  local genre="$1" f="$2"
  if [ -L "$f" ]; then
    noter "$genre|${f#"$R"}|lien $(readlink "$f")"
  elif [ -f "$f" ]; then
    noter "$genre|${f#"$R"}|$(empreinte <"$f")"
  fi
}

taches() {
  local f foyer
  [ -d "$R/etc" ] || { illisible "tâches"; return; }
  table "$R/etc/crontab"
  table "$R/etc/anacrontab"
  for f in "$R"/etc/cron.d/* "$R"/var/spool/cron/crontabs/*; do table "$f"; done
  for f in "$R"/etc/cron.{hourly,daily,weekly,monthly}/* "$R"/var/spool/cron/atjobs/[!.]* "$R/etc/rc.local"; do
    fichier tache "$f"
  done
  while IFS= read -r f; do fichier unite "$f"; done < <(
    for foyer in "$R/etc/systemd/system" "$R/usr/local/lib/systemd/system" "$R/etc/systemd/user"; do
      [ -d "$foyer" ] && find "$foyer" \( -type f -o -type l \) \( -name '*.service' -o -name '*.timer' -o -name '*.socket' -o \
        -name '*.path' -o -name '*.conf' \)
    done
    while IFS=: read -r _ foyer; do
      [ -d "$R$foyer/.config/systemd/user" ] && find "$R$foyer/.config/systemd/user" \( -type f -o -type l \)
    done < <(foyers)
  )
}

cles() {
  local compte foyer f ligne liste
  [ -r "$R/etc/passwd" ] && [ -r "$R/etc/ssh/sshd_config" ] || { illisible "clés"; return; }
  liste=$(foyers) && [ -n "$liste" ] || { illisible "clés"; return; }
  while IFS=: read -r compte foyer; do
    for f in "$R$foyer/.ssh/authorized_keys" "$R$foyer/.ssh/authorized_keys2"; do
      [ -e "$f" ] || continue
      [ -r "$f" ] || { illisible "clés"; continue; }
      while IFS= read -r ligne || [ -n "$ligne" ]; do
        [[ "$ligne" =~ ^[[:space:]]*(#|$) ]] && continue
        noter "cle|$compte|$(empreinte <<<"$ligne")" "fin de ligne : ${ligne##* }"
      done <"$f"
    done
  done <<<"$liste"
  # Un réglage SSH changé peut accepter des clés rangées ailleurs.
  fichier reglage-ssh "$R/etc/ssh/sshd_config"
  for f in "$R"/etc/ssh/sshd_config.d/*; do fichier reglage-ssh "$f"; done
}

comptes() {
  local nom uid shell groupe membres m f
  [ -r "$R/etc/passwd" ] && [ -r "$R/etc/group" ] || { illisible comptes; return; }
  while IFS=: read -r nom _ uid _ _ _ shell; do
    [ -n "$nom" ] && noter "compte|$nom|$uid|$shell"
  done <"$R/etc/passwd"
  while IFS=: read -r groupe _ _ membres; do
    case "$groupe" in root | sudo | admin | wheel | docker | lxd | shadow | disk) ;; *) continue ;; esac
    for m in ${membres//,/ }; do noter "groupe|$groupe|$m"; done
  done <"$R/etc/group"
  fichier droits "$R/etc/sudoers"
  for f in "$R"/etc/sudoers.d/*; do fichier droits "$f"; done
  [ ! -s "$R/etc/ld.so.preload" ] || noter "suspect|bibliothèque chargée de force|/etc/ld.so.preload"
}

programmes
ports
conteneurs
taches
cles
comptes

# Un tri en échec rendrait un relevé vide, donc « rien à signaler ».
trie=$(set -o pipefail; printf '%s\n' "${RELEVE[@]}" | sort -t $'\t' -k1,1 -u) && [ -n "$trie" ] || impossible
mapfile -t RELEVE <<<"$trie"

# ── Proposition de référence (à la main) ─────────────────────────────────────
if [ "$MODE" = proposer ]; then
  [ ! -L "$PROPOSEE" ] || impossible
  # Plusieurs passages se cumulent : les programmes de passage finissent par être vus.
  nouvelle=$({
    [ -f "$PROPOSEE" ] && cat "$PROPOSEE"
    # Jamais attendus : laissés en commentaire, pour que la personne qui relit les voie.
    printf '%s\n' "${RELEVE[@]}" | cut -f1 | sed -E 's/^(suspect|illisible)\|/# À EXAMINER : &/'
  } | sort -u) || impossible
  printf '%s\n' "$nouvelle" >"$PROPOSEE" || impossible
  chmod 600 "$PROPOSEE"
  dire "proposition écrite sur le serveur, à relire avant de la renommer"
  exit 0
fi

# ── Comparaison ──────────────────────────────────────────────────────────────
ATTENDUS=()
MOTIFS=()
IGNORES=()
declare -A EXACT=()
presente=non
# Une référence qu'un autre compte pourrait écrire ne vaut rien.
if [ -f "$REFERENCE" ] && [ ! -L "$REFERENCE" ] && [ -s "$REFERENCE" ] &&
  [ -O "$REFERENCE" ] && [[ "$(stat -c %a "$REFERENCE")" =~ ^[0-7]?[0-7][0145][0145]$ ]]; then
  presente=oui
  mapfile -t ATTENDUS <"$REFERENCE"
  for a in "${ATTENDUS[@]}"; do
    [[ "$a" =~ ^[[:space:]]*(#|$) ]] && continue
    EXACT["$a"]=1
    [[ "$a" == *'*'* ]] || continue
    # Un motif sans rubrique, ou presque sans lettres (« * », « programme|/* »), accepterait tout : ignoré.
    reste="${a#*|}"
    reste="${reste//[*?|]/}"
    if [[ "$a" =~ ^[a-z-]+\| ]] && [ "${#reste}" -ge 4 ]; then MOTIFS+=("$a"); else IGNORES+=("$a"); fi
  done
fi

attendu() {
  local m
  case "$1" in suspect\|* | illisible\|*) return 1 ;; esac
  [ -z "${EXACT["$1"]:-}" ] || return 0
  for m in "${MOTIFS[@]}"; do
    # shellcheck disable=SC2053 # motif voulu
    [[ "$1" == $m ]] && return 0
  done
  return 1
}

ECARTS=()
for ligne in "${RELEVE[@]}"; do
  element="${ligne%%$'\t'*}"
  if [ "$presente" = non ]; then
    case "$element" in suspect\|* | illisible\|*) ECARTS+=("$ligne") ;; esac
  elif ! attendu "$element"; then
    ECARTS+=("$ligne")
  fi
done

n="${#ECARTS[@]}"
if [ "$presente" = non ]; then
  verdict="référence absente, détail sur le serveur"
elif [ "$n" -eq 0 ]; then
  verdict="rien à signaler"
elif [ "$n" -eq 1 ]; then
  verdict="1 écart, détail sur le serveur"
else
  verdict="$n écarts, détail sur le serveur"
fi

# Un fichier par jour du mois, réécrit le mois suivant : rien à effacer.
RAPPORT="$DOSSIER/compte-rendu-$(date -u +%d).txt"
[ ! -L "$RAPPORT" ] || impossible
{
  echo "contrôle du serveur — $(date -u '+%F %T') UTC — $verdict"
  [ "$presente" = oui ] || echo "référence absente ou non protégée : $REFERENCE"
  [ "${#IGNORES[@]}" -eq 0 ] || printf 'motif trop large, ignoré : %s\n' "${IGNORES[@]}"
  [ "$n" -eq 0 ] || printf '%s\n' "${ECARTS[@]}"
} >"$RAPPORT" || impossible
chmod 600 "$RAPPORT"

dire "$verdict"
[ "$verdict" = "rien à signaler" ] && exit 0
exit 1
