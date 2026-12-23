#!/usr/bin/env bash
# P-autonomie-14 — l'état d'un passage, transmis d'un job à l'autre (un job par compte API).
#
#   etat-passage.sh chiffrer      env SEMAINE RESTE_MOIS DEPENSE FIN TENTATIVE → une ligne chiffrée sur stdout
#   etat-passage.sh dechiffrer    env ETAT TENTATIVE [PLAFOND_PASSAGE_USD]     → fichiers de $RUNNER_TEMP
#
# Fichiers écrits par `dechiffrer` : semaine, reste-mois-brut (reste du mois), depense-avant (déjà dépensé par les
# comptes précédents), fin-passage (heure limite, époque) et, si PLAFOND_PASSAGE_USD est donné, reste-mois :
# min(reste du mois, plafond du passage − déjà dépensé), seule valeur lue par l'étape Passage.
#
# DÉPÔT PUBLIC : une sortie de job s'affiche en clair dès qu'une étape l'évalue dans son `env:`. L'état porte des
# montants : il est donc chiffré (AES-256, clé dérivée de SEO_EQUIPE_JETON, que chaque job hors agent tient déjà).
# Écrit en lettres a-p SEULEMENT : GitHub jette sans erreur une sortie de job qui contient la valeur d'un secret,
# et les plafonds sont des secrets faits de quelques chiffres.
# FERMÉ PAR DÉFAUT : état absent, illisible, d'une autre tentative ou épuisé = code 1, aucun lancement.
# Aucun montant affiché, jamais `set -x`, jeton jamais en argument.
set -uo pipefail

: "${SEO_EQUIPE_JETON:?}"
RE_NB='^[0-9]+(\.[0-9]+)?$'
AES=(openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -pass env:SEO_EQUIPE_JETON)

non() {
  echo "::error::État du passage : $1. Aucun lancement." >&2
  exit 1
}

# Une seule règle de forme, à l'écriture comme à la lecture.
valider() {
  [[ "$1" =~ ^[0-9]{4}-S[0-9]{2}$ ]] || non "semaine invalide"
  [[ "$2" =~ $RE_NB && "$3" =~ $RE_NB ]] || non "montant invalide"
  [[ "$4" =~ ^[0-9]{10}$ ]] || non "heure limite invalide"
  [[ "$5" =~ ^[0-9]+$ ]] || non "tentative invalide"
}

case "${1:-}" in
  chiffrer)
    valider "${SEMAINE:-}" "${RESTE_MOIS:-}" "${DEPENSE:-}" "${FIN:-}" "${TENTATIVE:-}"
    code="$(printf 'v1 %s %s %s %s %s' "$SEMAINE" "$RESTE_MOIS" "$DEPENSE" "$FIN" "$TENTATIVE" |
      "${AES[@]}" -e 2>/dev/null | od -An -v -tx1 | tr -d ' \n' | tr '0-9a-f' 'a-p')" || non "chiffrement impossible"
    [ -n "$code" ] || non "chiffrement impossible"
    printf '%s\n' "$code"
    ;;

  dechiffrer)
    : "${RUNNER_TEMP:?}"
    [[ "${ETAT:-}" =~ ^([a-p]{2})+$ ]] || non "absent ou illisible"
    clair="$(printf '%b' "$(printf '%s' "$ETAT" | tr 'a-p' '0-9a-f' | sed 's/../\\x&/g')" |
      "${AES[@]}" -d 2>/dev/null | tr -d '\0')" || non "absent ou illisible"
    read -r version semaine reste depense fin tentative surplus <<<"$clair"
    [ "$version" = "v1" ] && [ -z "$surplus" ] || non "absent ou illisible"
    valider "$semaine" "$reste" "$depense" "$fin" "$tentative"
    # « Re-run failed jobs » relancerait un compte seul, sans reprendre le verrou de la semaine : refus.
    [ "$tentative" = "${TENTATIVE:-}" ] ||
      non "il vient d'une autre tentative du run ; relancer TOUS les jobs, pas seulement ceux en échec"
    umask 077
    printf '%s' "$semaine" > "$RUNNER_TEMP/semaine"
    printf '%s' "$reste" > "$RUNNER_TEMP/reste-mois-brut"
    printf '%s' "$depense" > "$RUNNER_TEMP/depense-avant"
    printf '%s' "$fin" > "$RUNNER_TEMP/fin-passage"
    if [ -n "${PLAFOND_PASSAGE_USD+x}" ]; then
      [[ "$PLAFOND_PASSAGE_USD" =~ $RE_NB ]] || non "plafond du passage absent ou invalide"
      r="$(awk -v m="$reste" -v p="$PLAFOND_PASSAGE_USD" -v d="$depense" 'BEGIN{r=p-d; if(m<r)r=m; printf "%.4f", (r<0)?0:r}')"
      awk -v r="$r" 'BEGIN{exit !(r>0)}' || non "plafond du passage ou du mois atteint"
      printf '%s' "$r" > "$RUNNER_TEMP/reste-mois"
    fi
    echo "État du passage repris (aucun montant affiché)."
    ;;

  *)
    echo "usage : etat-passage.sh chiffrer | dechiffrer" >&2
    exit 2
    ;;
esac
