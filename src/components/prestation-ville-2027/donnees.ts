/**
 * Données locales d'une page prestation × ville : ce qui est RÉEL pour ce couple ville × famille, et rien d'autre.
 * La copie longue d'une ville (`ville.copy.services`) est écrite à la main par ville ; quand elle existe et qu'elle
 * passe le registre (aucun prix, aucun mot refusé), elle fournit les raisons locales et des questions propres.
 * Sinon : aucun texte local, la page garde ses textes de famille et reste en `noindex`.
 */
import type { Ville } from "@/content/villes";
import type { VilleServiceCopyLocale } from "@/content/villes/copy/types";

import type { FamillePrestation } from "./contenu";
import { texteSur } from "./contenu";

/** Copie longue d'une ville pour une famille (clés internes : « interventions », « un-a-un »…). */
export function copieDeLaFamille(
  ville: Ville,
  famille: FamillePrestation,
): VilleServiceCopyLocale | undefined {
  const s = ville.copy?.services;
  if (!s) return undefined;
  const bloc =
    famille === "un-a-un" ? s.unAUn : famille === "sites-web-augmentes" ? s.sitesWeb : s[famille];
  return bloc?.fr;
}

export interface LocalReel {
  /** Raisons locales (texte propre à la ville), au plus 4, toutes conformes au registre. */
  raisons: ReadonlyArray<string>;
  /** Questions propres à la ville et à la famille, au plus 3, conformes au registre. */
  faq: ReadonlyArray<{ q: string; r: string }>;
}

export function localReel(ville: Ville, famille: FamillePrestation): LocalReel {
  const c = copieDeLaFamille(ville, famille);
  if (!c) return { raisons: [], faq: [] };
  return {
    raisons: c.whyHere.filter(texteSur).slice(0, 4),
    faq: c.faq
      .filter((f) => texteSur(f.q) && texteSur(f.a))
      .slice(0, 3)
      .map((f) => ({ q: f.q, r: f.a })),
  };
}

/** Vrai si la page porte un contenu local réel (condition nécessaire pour être indexable). */
export const aContenuLocal = (l: LocalReel): boolean => l.raisons.length > 0 && l.faq.length > 0;
