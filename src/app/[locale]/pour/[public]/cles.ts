import type { PageRefonte } from "@/lib/refonte/pages";

/** Clé d'interrupteur de chaque page (`REFONTE.pages["pour-<slug>"]`), une par public : allumage page par page. */
const CLES: Readonly<Record<string, PageRefonte>> = {
  tpe: "pour-tpe",
  pme: "pour-pme",
  eti: "pour-eti",
  "grands-groupes": "pour-grands-groupes",
  associations: "pour-associations",
  administrations: "pour-administrations",
  federations: "pour-federations",
};

/** Les sept publics, dans l'ordre des maquettes (aussi `PAGES_POUR`, testé). */
export const SLUGS_POUR: readonly string[] = Object.keys(CLES);

export function clePourOuNull(slug: string): PageRefonte | null {
  return CLES[slug] ?? null;
}

export function clePour(slug: string): PageRefonte {
  const cle = clePourOuNull(slug);
  if (!cle) throw new Error(`Public inconnu : ${slug}`);
  return cle;
}
