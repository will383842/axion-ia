#!/usr/bin/env bash
# Copie du dépôt HORS de git, avec les passages fictifs, pour voir « Ils parlent de nous ». Rien ne change dans le dépôt.
#   bash copie-ils-parlent.sh <dossier de copie> <vide|plein>
#  vide  : clé « ancienne », aperçu admin simulé, aucun passage (ce que voit un administrateur aujourd'hui) ;
#  plein : clé « nouvelle » et passages fictifs (ce que verrait le public).
set -euo pipefail
ICI="$(cd "$(dirname "$0")" && pwd)"; DEPOT="$(cd "$ICI/../../.." && pwd)"; COPIE="$1"; MODE="$2"
if [ ! -d "$COPIE/src" ]; then
  mkdir -p "$COPIE"
  git -C "$DEPOT" archive HEAD | tar -x -C "$COPIE"
  cp -al "$DEPOT/node_modules" "$COPIE/node_modules"
  cp -a "$DEPOT/prisma/generated" "$COPIE/prisma/generated"
fi
git -C "$DEPOT" show HEAD:src/content/ils-parlent-de-nous.ts > "$COPIE/src/content/ils-parlent-de-nous.ts"
git -C "$DEPOT" show HEAD:src/lib/refonte/pages.ts > "$COPIE/src/lib/refonte/pages.ts"
git -C "$DEPOT" show HEAD:src/lib/refonte/apercu.ts > "$COPIE/src/lib/refonte/apercu.ts"
if [ "$MODE" = vide ]; then
  printf 'export async function lireApercu(): Promise<boolean> {\n  return true;\n}\n' > "$COPIE/src/lib/refonte/apercu.ts"
else
  sed 's#"../../../src/content/ils-parlent-de-nous"#"./ils-parlent-de-nous"#' "$ICI/passages-fictifs.ts" > "$COPIE/src/content/passages-fictifs.ts"
  sed -i 's#^export const PASSAGES: .*#import { PASSAGES_FICTIFS } from "./passages-fictifs";\nexport const PASSAGES: readonly Passage[] = PASSAGES_FICTIFS;#' "$COPIE/src/content/ils-parlent-de-nous.ts"
  sed -i 's#"ils-parlent-de-nous": "ancienne"#"ils-parlent-de-nous": "nouvelle"#' "$COPIE/src/lib/refonte/pages.ts"
  mkdir -p "$COPIE/public/recette-fictive"
  python3 "$ICI/images-fictives.py" "$COPIE/public/recette-fictive"
fi
