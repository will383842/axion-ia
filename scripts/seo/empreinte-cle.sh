#!/usr/bin/env bash
# Empreinte COURTE d'une valeur secrète : les 12 premiers caractères de son SHA-256.
#
# La valeur est lue sur l'entrée standard (octets exacts, aucun saut de ligne ajouté) ; seule
# l'empreinte sort. Elle permet de comparer deux copies d'une clé sans jamais l'écrire.
# Usage : printf '%s' "$VALEUR" | bash scripts/seo/empreinte-cle.sh
set -euo pipefail
sha256sum | cut -c1-12
