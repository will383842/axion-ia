#!/usr/bin/env bash
# Pose et retrait d'UN fichier de règle du proxy. Envoyé au serveur derrière `traefik-lecture.sh` par
# `.github/workflows/origine-cloudflare.yml`. Journal PUBLIC : phrases neutres, aucun nom de conteneur.
# Traefik relit son dossier tout seul : rien n'est relancé.
#
#   etat <sha256> <base64>            état du fichier, puis du proxy
#   ipv6                              lecture : « adresse code » pour chaque adresse IPv6 publique du serveur
#   hotes                             domaines publiés par le proxy (jamais affichés par le workflow)
#   poser <jeton> <sha256> <base64>   écrit le fichier ; un filet le retire sans « confirmer »
#   confirmer <jeton>                 garde le fichier
#   annuler <jeton>                   retire le fichier de CE run, s'il n'est pas confirmé
#   retirer                           retire le fichier, quel que soit l'état du proxy
set -uo pipefail

DOSSIER_ATTENDU=/data/coolify/proxy/dynamic
DOSSIER="${RACINE_ESSAI:-}$DOSSIER_ATTENDU"
FICHIER="$DOSSIER/origine-cloudflare.yaml"
MARQUE="# axion-ia : origine-cloudflare"
# Présent tant que la pose n'est pas confirmée ; contient le jeton du run. Hors du dossier surveillé, et sur le disque :
# il survit à un redémarrage du serveur, « etat » le signale alors.
TEMOIN="${RACINE_ESSAI:-}/var/lib/axion-origine-cloudflare"
DELAI_SECOURS="${DELAI_SECOURS:-900}"
DELAI_ANNULATION="${DELAI_ANNULATION:-10}"
CIBLE=coolify.axion-ia.com

refuser() {
  echo "::error::$1"
  exit 1
}
est_le_notre() { [ -f "$FICHIER" ] && [ ! -L "$FICHIER" ] && [ "$(head -n 1 "$FICHIER")" = "$MARQUE" ]; }
existe() { [ -e "$FICHIER" ] || [ -L "$FICHIER" ]; }

controler_proxy() {
  case "$(traefik_version)" in
    3.*) ;;
    *) refuser "version de Traefik illisible ou autre que 3 : rien n'est écrit." ;;
  esac
  [ "$(traefik_surveille)" = "oui" ] || refuser "dossier dynamique non surveillé : rien n'est écrit."
  [ "$(traefik_dossier_serveur)" = "$DOSSIER_ATTENDU" ] || refuser "dossier dynamique inattendu : rien n'est écrit."
  traefik_options | grep -iE '^--entrypoints\.https\.address=:443(/tcp)?$' >/dev/null ||
    refuser "point d'entrée https inattendu : rien n'est écrit."
  [ -d "$DOSSIER" ] || refuser "dossier dynamique absent : rien n'est écrit."
}

retirer() {
  existe || {
    echo "Fichier : déjà absent."
    return 0
  }
  est_le_notre || refuser "le fichier en place ne porte pas notre marque : rien n'est retiré."
  rm -f -- "$FICHIER"
  existe && refuser "le fichier est encore là."
  echo "Fichier retiré."
}

ACTION="${1:-}"
case "$ACTION" in
  etat)
    if ! existe; then
      echo "Fichier : absent."
    elif [ "$(sha256sum <"$FICHIER" | cut -d ' ' -f 1)" = "${2:?}" ]; then
      echo "Fichier : présent, identique à celui du dépôt."
    else
      echo "Fichier : présent, différent de celui du dépôt."
    fi
    if [ -e "$TEMOIN" ]; then
      if [ $(($(date +%s) - $(stat -c %Y "$TEMOIN"))) -gt $((DELAI_SECOURS + 60)) ]; then
        echo "::warning::pose jamais confirmée, et le retrait automatique n'a pas eu lieu : lancer « retirer »."
      else
        echo "Pose en cours, non confirmée."
      fi
    fi
    # En dernier : un proxy non conforme ne doit pas cacher l'état du fichier.
    controler_proxy
    echo "Proxy : conforme à ce que la règle attend."
    ;;

  ipv6)
    # Une demande ordinaire du serveur vers sa propre adresse publique. Rien n'est écrit.
    ADRESSES="$(ip -6 -o addr show scope global 2>/dev/null </dev/null)" || {
      echo illisible
      exit 0
    }
    ADRESSES="$(sed -nE 's#^.* inet6 ([23][0-9a-f:]+)/.*$#\1#p' <<<"$ADRESSES" | sort -u)"
    [ -n "$ADRESSES" ] || {
      echo aucune
      exit 0
    }
    while read -r a; do
      code="$(curl -sk --noproxy '*' -m 8 -o /dev/null -w '%{http_code}' \
        --connect-to "$CIBLE:443:[$a]:443" "https://$CIBLE/login" 2>/dev/null </dev/null)"
      echo "$a ${code:-000}"
    done <<<"$ADRESSES"
    ;;

  hotes)
    # shellcheck disable=SC2016 # gabarit de docker, pas des variables du shell
    {
      docker ps -q 2>/dev/null </dev/null |
        xargs -r docker inspect -f '{{range $k, $v := .Config.Labels}}{{$k}}={{println $v}}{{end}}' 2>/dev/null
      cat "$DOSSIER"/*.y*ml 2>/dev/null
    } | grep -oE '\bHost\([^)]*\)' | grep -oE "[a-z0-9-]+(\.[a-z0-9-]+)+" | sort -u
    ;;

  poser)
    JETON="${2:?}"
    controler_proxy
    if existe; then refuser "un fichier de ce nom est déjà en place : lancer « retirer » d'abord."; fi
    # Préparé à côté du dossier surveillé, vérifié, puis déplacé d'un coup : Traefik ne lit jamais un fichier partiel.
    PREPARE="$(mktemp "${DOSSIER%/*}/.origine-cloudflare.XXXXXX")" || refuser "préparation impossible."
    trap 'rm -f -- "$PREPARE"' EXIT
    printf '%s' "${4:?}" | base64 -d >"$PREPARE" 2>/dev/null
    [ "$(sha256sum <"$PREPARE" | cut -d ' ' -f 1)" = "${3:?}" ] || refuser "contenu abîmé en route : rien n'est écrit."
    [ "$(head -n 1 "$PREPARE")" = "$MARQUE" ] || refuser "marque absente du fichier : rien n'est écrit."
    chmod 644 "$PREPARE"
    printf '%s\n' "$JETON" >"$TEMOIN" || refuser "témoin impossible à écrire : rien n'est écrit."
    # Filet : si le run meurt avant « confirmer » ou « annuler », le serveur retire le fichier lui-même.
    # shellcheck disable=SC2016 # développé par le shell détaché
    setsid nohup bash -c 'sleep "$1"
      if [ "$(cat "$3" 2>/dev/null)" = "$4" ]; then rm -f -- "$2" "$3"; fi' \
      filet "$DELAI_SECOURS" "$FICHIER" "$TEMOIN" "$JETON" >/dev/null 2>&1 </dev/null &
    mv -n -- "$PREPARE" "$FICHIER"
    est_le_notre || refuser "écriture non constatée."
    echo "Fichier posé, en attente de contrôle."
    ;;

  confirmer)
    [ "$(cat "$TEMOIN" 2>/dev/null)" = "${2:?}" ] || refuser "aucune pose de ce run à confirmer."
    est_le_notre || refuser "fichier absent au moment de confirmer."
    rm -f -- "$TEMOIN"
    est_le_notre || refuser "fichier absent après confirmation."
    echo "Pose confirmée."
    ;;

  annuler)
    JETON="${2:?}"
    # Un arrêt peut tomber pendant la pose : le fichier arrive alors après cette demande. On le guette quelques secondes.
    FIN=$((SECONDS + DELAI_ANNULATION))
    while :; do
      if [ "$(cat "$TEMOIN" 2>/dev/null)" = "$JETON" ] && existe; then
        retirer
        rm -f -- "$TEMOIN"
        exit 0
      fi
      [ "$SECONDS" -lt "$FIN" ] || break
      sleep 1
    done
    if existe; then refuser "un fichier est en place, sans pose en attente pour ce run : lancer « etat »."; fi
    if [ "$(cat "$TEMOIN" 2>/dev/null)" = "$JETON" ]; then rm -f -- "$TEMOIN"; fi
    echo "Aucun fichier en place : rien à retirer."
    ;;

  retirer)
    retirer
    rm -f -- "$TEMOIN"
    ;;

  *) refuser "action inconnue." ;;
esac
