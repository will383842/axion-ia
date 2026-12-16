#!/bin/sh
# Archive restaurable des WebP visés par ecrire-xmp (workflow galerie-textes-images.yml).
#
# Écrit pour le sh et les outils BusyBox du conteneur de production (node:22-alpine) : aucune
# option GNU (pas de --null, -print0, sort -z). Les noms passent par une liste à un nom par
# ligne, ce qui est sûr parce que `liste` n'accepte que <uuid>/<nom>.webp sans espace ni saut
# de ligne. Exécuté pour de vrai sous BusyBox par tests/unit/ci/galerie-archive-webp.spec.ts.
#
#   sh archive-webp.sh liste <manifeste.json>          > liste.txt   (chemins relatifs triés)
#   sh archive-webp.sh taille-ko <racine> <liste.txt>                (taille de l'archive, en Ko)
#   sh archive-webp.sh inventaire <racine> <liste.txt> > inventaire.sha256
#   sh archive-webp.sh archiver <racine> <liste.txt>   > webp-avant.tar
#   sh archive-webp.sh verifier <webp-avant.tar> <liste.txt>         (noms de l'archive = liste)
#
# Rétablir (octets d'origine des seuls fichiers de l'archive), puis prouver le rétablissement :
#   tar -xf - -C <racine> < webp-avant.tar
#   cd <racine> && sha256sum -c -s - < inventaire.sha256
set -eu

NOM_SUR='^[0-9a-f]\{8\}-[0-9a-f]\{4\}-[0-9a-f]\{4\}-[0-9a-f]\{4\}-[0-9a-f]\{12\}/[A-Za-z0-9._-]\{1,200\}\.webp$'

echec() {
  echo "archive-webp : $*" >&2
  exit 1
}

# Liste non vide, chaque ligne au format sûr, sans doublon.
controler_liste() {
  [ -s "$1" ] || echec "liste vide : $1"
  if grep -v -- "$NOM_SUR" "$1" >/dev/null; then echec "nom hors format dans $1"; fi
  [ "$(sort "$1" | uniq -d | wc -l)" -eq 0 ] || echec "nom en double dans $1"
}

# Chaque fichier listé existe et est un fichier ordinaire (pas un lien).
controler_fichiers() {
  while IFS= read -r f; do
    [ -f "$1/$f" ] && [ ! -L "$1/$f" ] || echec "absent ou non ordinaire : $f"
  done <"$2"
}

commande="${1:-}"
case "$commande" in
  liste)
    [ $# -eq 2 ] || echec "usage : liste <manifeste.json>"
    tmp="$(mktemp)"
    node -e '
      const m = JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8"));
      if (!m || typeof m !== "object" || Array.isArray(m)) process.exit(1);
      process.stdout.write(Object.keys(m).sort().map((k) => k + "\n").join(""));
    ' "$2" >"$tmp" || {
      rm -f "$tmp"
      echec "manifeste illisible : $2"
    }
    ( controler_liste "$tmp" ) || {
      rm -f "$tmp"
      exit 1
    }
    cat "$tmp"
    rm -f "$tmp"
    ;;
  taille-ko)
    [ $# -eq 3 ] || echec "usage : taille-ko <racine> <liste>"
    controler_liste "$3"
    controler_fichiers "$2" "$3"
    # En-tête de 512 o par fichier + contenu arrondi à 512 o, + fin d'archive et marge.
    (cd "$2" && xargs stat -c %s <"$3") |
      awk '{ s += int(($1 + 511) / 512) * 512 + 512 } END { print int(s / 1024) + 20 }'
    ;;
  inventaire)
    [ $# -eq 3 ] || echec "usage : inventaire <racine> <liste>"
    controler_liste "$3"
    controler_fichiers "$2" "$3"
    (cd "$2" && xargs sha256sum <"$3")
    ;;
  archiver)
    [ $# -eq 3 ] || echec "usage : archiver <racine> <liste>"
    controler_liste "$3"
    controler_fichiers "$2" "$3"
    tar -cf - -C "$2" -T "$3"
    ;;
  verifier)
    [ $# -eq 3 ] || echec "usage : verifier <archive.tar> <liste>"
    controler_liste "$3"
    [ -s "$2" ] || echec "archive vide : $2"
    noms="$(mktemp)"
    # Pas de tube ici : le code de sortie de tar (archive tronquée, illisible) doit compter.
    tar -tf "$2" >"$noms" 2>/dev/null || {
      rm -f "$noms"
      echec "archive illisible ou tronquée : $2"
    }
    sed 's#^\./##' "$noms" | sort >"$noms.tri"
    mv "$noms.tri" "$noms"
    if sort "$3" | cmp -s - "$noms"; then
      echo "$(wc -l <"$noms" | tr -d ' ') fichiers, noms identiques à la liste"
      rm -f "$noms"
    else
      rm -f "$noms"
      echec "les noms de l'archive diffèrent de la liste"
    fi
    ;;
  *)
    echec "commande inconnue : '$commande' (liste, taille-ko, inventaire, archiver, verifier)"
    ;;
esac
