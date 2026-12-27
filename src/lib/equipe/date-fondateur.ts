/** `lastmod` de la fiche du fondateur dans `equipe.xml`, repris par l'index des plans. */
import { FONDATEUR_V8_REVISION_DATE } from "@/content/equipe/fondateur-v8";
import { WILLIAMS_REVISION_DATE } from "@/content/equipe/williams";
import { lastmodPageFondateur } from "@/lib/equipe/fondateur/page-v2";

/** Dernière révision réelle des textes de la fiche du fondateur (la plus récente des deux versions). */
export function dateRevisionFondateur(): Date {
  return new Date(
    Math.max(Date.parse(WILLIAMS_REVISION_DATE), Date.parse(FONDATEUR_V8_REVISION_DATE)),
  );
}

/**
 * `lastmod` de la fiche dans `equipe.xml` : la révision des textes, ou la modification faite en console
 * sur la page v8 quand elle est servie (plus récente). Lecture en échec : la révision des textes.
 */
export async function lastmodFicheFondateur(): Promise<Date> {
  const textes = dateRevisionFondateur();
  try {
    const page = await lastmodPageFondateur();
    return page > textes ? page : textes;
  } catch {
    return textes;
  }
}
