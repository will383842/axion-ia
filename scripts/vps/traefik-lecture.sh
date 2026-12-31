#!/usr/bin/env bash
# Lecture des réglages du proxy du serveur. Aucune écriture. Ce fichier ne fait que définir des fonctions : les
# workflows l'envoient au serveur DEVANT un autre script (`cat traefik-lecture.sh autre.sh | ssh … bash -s`).
# Pas de `| grep -q` ici ni dans les scripts qui suivent : sous `pipefail`, sa sortie anticipée fausse le résultat.
# Toute fonction rend une réponse vide si la lecture échoue ; aucune ne laisse passer un message de docker.

PROXY=coolify-proxy

# Les options de lancement du proxy, une par ligne.
traefik_options() {
  docker inspect -f '{{range .Config.Entrypoint}}{{println .}}{{end}}{{range .Config.Cmd}}{{println .}}{{end}}' \
    "$PROXY" 2>/dev/null </dev/null
}

traefik_version() {
  docker exec "$PROXY" traefik version 2>/dev/null </dev/null |
    sed -nE 's/^Version:[[:space:]]+v?([0-9]+\.[0-9]+\.[0-9]+)$/\1/p' | head -n 1
}

# Empreinte « sha256:… » de l'image officielle que le proxy exécute, telle que le registre la publie. Vide sinon.
traefik_empreinte() {
  local image
  image="$(docker inspect -f '{{.Image}}' "$PROXY" 2>/dev/null </dev/null)"
  [ -n "$image" ] || return 0
  docker inspect --type image -f '{{range .RepoDigests}}{{println .}}{{end}}' "$image" 2>/dev/null </dev/null |
    sed -nE 's#^(docker\.io/)?(library/)?traefik@(sha256:[0-9a-f]{64})$#\3#p' | head -n 1
}

# Noms seulement (jamais les ports), séparés par des espaces.
traefik_points_entree() {
  traefik_options | sed -nE 's/^--entrypoints\.([A-Za-z0-9_-]+)[.=].*$/\1/Ip' | sort -u | paste -sd ' ' -
}

# Le dossier dynamique, vu DANS le conteneur.
traefik_dossier() {
  traefik_options | sed -nE 's#^--providers\.file\.directory=(/[A-Za-z0-9_./-]*[A-Za-z0-9_-])/*$#\1#Ip' | head -n 1
}

# oui | non | (vide : aucun dossier déclaré, ou proxy illisible). Traefik surveille par défaut.
traefik_surveille() {
  [ -n "$(traefik_dossier)" ] || return 0
  if traefik_options | grep -iE '^--providers\.file\.watch=(false|0|f)$' >/dev/null; then echo non; else echo oui; fi
}

# Les fichiers (vus DANS le conteneur) où le proxy garde les certificats qu'il demande, un par ligne.
traefik_certificats() {
  traefik_options |
    sed -nE 's#^--certificatesresolvers\.[A-Za-z0-9_-]+\.acme\.storage=(/[A-Za-z0-9_./-]+)$#\1#Ip' | sort -u
}

# Comment l'émetteur <nom> prouve la possession du domaine : http, dns ou tls. Une ligne par défi déclaré.
traefik_defis() {
  traefik_options | grep -viE '=(false|0|f)$' |
    sed -nE "s/^--certificatesresolvers\.$1\.acme\.(http|dns|tls)challenge([.=].*)?\$/\1/Ip" |
    tr '[:upper:]' '[:lower:]' | sort -u
}

# Le même dossier, vu depuis le serveur : montage le plus précis qui le contient.
traefik_dossier_serveur() {
  local dedans source destination meilleur="" rendu=""
  dedans="$(traefik_dossier)"
  [ -n "$dedans" ] || return 0
  while IFS='|' read -r source destination; do
    destination="${destination%/}"
    [ -n "$destination" ] || continue
    case "$dedans/" in
      "$destination"/*)
        if [ "${#destination}" -gt "${#meilleur}" ]; then
          meilleur="$destination"
          rendu="${source%/}${dedans#"$destination"}"
        fi ;;
    esac
  done < <(docker inspect -f '{{range .Mounts}}{{.Source}}|{{.Destination}}{{println}}{{end}}' "$PROXY" 2>/dev/null </dev/null)
  printf '%s\n' "$rendu"
}
