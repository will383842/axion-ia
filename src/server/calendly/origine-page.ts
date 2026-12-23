/**
 * [E8b] Page d'un collaborateur d'où vient une réservation, lue dans `utm_term` (posé par E8a) ou, à
 * défaut, dans `utm_content` de forme `diagnostic:equipe-<x>`.
 *
 * Pure lecture : aucune base, aucun interrupteur, aucun envoi, aucune écriture. Sans dépendance
 * Next (utilisable dans le worker et dans la console). La vérification que `<x>` est bien le slug
 * d'une fiche publiée est faite par l'appelant.
 */

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const GENERIQUES = new Set(["hub", "page", "page-email"]);

function lire(valeur: string | null | undefined): string | null {
  if (typeof valeur !== "string" || !valeur.startsWith("equipe-")) return null;
  const x = valeur.slice("equipe-".length);
  if (!x || !SLUG.test(x) || GENERIQUES.has(x) || x.endsWith("-email")) return null;
  return x;
}

export function slugDeLaPageDeOrigine(e: {
  utmTerm: string | null;
  utmContent: string | null;
}): string | null {
  if (e.utmTerm) return lire(e.utmTerm);
  const m = /^diagnostic:(.+)$/.exec(e.utmContent ?? "");
  return m ? lire(m[1]) : null;
}
