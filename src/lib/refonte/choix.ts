import { cache } from "react";
import type { Metadata } from "next";
import { REFONTE, type ChoixRefonte, type PageRefonte } from "./pages";

/**
 * Choix de la version d'une page (refonte 2027). SERVEUR seulement.
 *
 * - locale ≠ « fr » : toujours faux (la locale anglaise est renvoyée vers le français par `proxy.ts`).
 * - clé à « nouvelle » : vrai, pour tout le monde. AUCUN accès au cookie ni à la session.
 * - clé à « ancienne » : vrai seulement en aperçu admin. `apercu.ts` (donc `@/auth`) n'est chargé QU'ICI, à la
 *   demande ; `lireApercu()` ne lit rien sans le cookie d'aperçu, la page reste donc statique pour le public.
 *
 * Mémorisé par requête (`cache`) : la page et `generateMetadata` ne le calculent qu'une fois.
 */
const apercuActif = cache(async (): Promise<boolean> => {
  const { lireApercu } = await import("./apercu");
  return lireApercu();
});

export async function pageNouvelle(id: PageRefonte, locale: string): Promise<boolean> {
  if (locale !== "fr") return false;
  if ((REFONTE.pages[id] as ChoixRefonte) === "nouvelle") return true;
  return apercuActif();
}

/**
 * À appeler sur les métadonnées de la version NOUVELLE, après `pageNouvelle(...)` vrai.
 * Clé encore à « ancienne » = on est en aperçu admin : `noindex, nofollow` (jamais indexé, jamais suivi).
 * Clé à « nouvelle » = page en ligne : métadonnées rendues telles quelles (indexables).
 */
export function avecApercu(id: PageRefonte, meta: Metadata): Metadata {
  if ((REFONTE.pages[id] as ChoixRefonte) === "nouvelle") return meta;
  return { ...meta, robots: { index: false, follow: false } };
}
