/**
 * [E1b] Adresses et libellés des deux boutons d'une page de collaborateur (module PUR).
 * Seule source de ces adresses : le gabarit les rend, il ne les construit jamais lui-même.
 */

/** Longueur maximale acceptée par `lireDepuis` (`choix-rendez-vous.ts`). */
const DEPUIS_MAX = 60;

/**
 * Origine `?depuis=` d'une page : `equipe-<slug>` (`equipe-<slug>-email` pour un lien d'e-mail).
 * Au-delà de 60 caractères, `equipe-page` / `equipe-page-email` : la visio se rattache alors par
 * l'adresse de la page.
 */
export function depuisDeLaFiche(slug: string, email = false): string {
  const complet = `equipe-${slug}${email ? "-email" : ""}`;
  if (complet.length <= DEPUIS_MAX) return complet;
  return email ? "equipe-page-email" : "equipe-page";
}

export interface LienContactFiche {
  libelle: string;
  href: string;
  variante: "primaire" | "contour";
  suivi: string;
}

/**
 * Les deux boutons, dans cet ordre : (1) « Écrire à {Prénom} » (plein), (2) « Réserver un appel avec
 * Axion-IA.com » (contour). Page de contact éteinte : (1) devient « Écrire à Axion-IA.com » et mène
 * au formulaire du site.
 */
export function liensContactFiche(e: {
  slug: string;
  prenom: string;
  contactPage: boolean;
}): ReadonlyArray<LienContactFiche> {
  const depuis = depuisDeLaFiche(e.slug);
  return [
    {
      libelle: e.contactPage ? `Écrire à ${e.prenom}` : "Écrire à Axion-IA.com",
      href: e.contactPage ? `/equipe/${e.slug}/contact` : `/contact?depuis=${depuis}`,
      variante: "primaire",
      suivi: "contact",
    },
    {
      libelle: "Réserver un appel avec Axion-IA.com",
      href: `/appel?depuis=${depuis}`,
      variante: "contour",
      suivi: "appel",
    },
  ];
}
