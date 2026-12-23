/** `lastmod` de la fiche du fondateur dans `equipe.xml`, repris par l'index des plans. */
import { FONDATEUR_V8_REVISION_DATE } from "@/content/equipe/fondateur-v8";
import { WILLIAMS_REVISION_DATE } from "@/content/equipe/williams";

/** Dernière révision réelle des textes de la fiche du fondateur (la plus récente des deux versions). */
export function dateRevisionFondateur(): Date {
  return new Date(
    Math.max(Date.parse(WILLIAMS_REVISION_DATE), Date.parse(FONDATEUR_V8_REVISION_DATE)),
  );
}
