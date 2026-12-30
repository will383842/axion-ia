// Articles et produits d'un site : ce qu'on peut y mettre, ce qui y est déjà. Fonctions pures.

import type { ContenuBacklinks, PossibleBacklinks, SiteBacklinks } from "@/server/backlinks/schema";

export type Genre = "articles" | "produits";

const sansAccents = (texte: string): string =>
  texte.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Le genre d'un contenu d'après son type. Une fiche, un profil ou une offre d'emploi : aucun. */
export function genreDe(type: string | null): Genre | null {
  const mot = sansAccents(type ?? "");
  if (/\b(produits?|services?)\b/.test(mot)) return "produits";
  if (/\b(articles?|actualites?|lettres?|posts?|blog|tribunes?|communiques?|presse)\b/.test(mot)) {
    return "articles";
  }
  return null;
}

export const estEnLigne = (contenu: ContenuBacklinks): boolean => contenu.etat === "publié";

/** En ligne ou programmés, les en ligne d'abord. Ni brouillon, ni contenu encore à faire. */
export function contenusDe(site: SiteBacklinks, genre: Genre): ContenuBacklinks[] {
  const gardes = site.contenus.filter(
    (c) => genreDe(c.type) === genre && (estEnLigne(c) || c.etat === "programmé"),
  );
  return [...gardes.filter(estEnLigne), ...gardes.filter((c) => !estEnLigne(c))];
}

/** Un contenu déjà en ligne prouve que c'est possible, sauf réponse déjà donnée. */
export function possibleDe(site: SiteBacklinks, genre: Genre): PossibleBacklinks {
  const dit = site.accepte?.[genre] ?? "a-verifier";
  if (dit !== "a-verifier") return dit;
  return contenusDe(site, genre).some(estEnLigne) ? "oui" : dit;
}

/** Possible gratuitement, et rien en ligne ni programmé. */
export const resteAMettre = (site: SiteBacklinks, genre: Genre): boolean =>
  possibleDe(site, genre) === "oui" && contenusDe(site, genre).length === 0;
