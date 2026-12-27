import { aPageDeReference, aVille, liensReference } from "@/content/villes/page-de-reference";

/**
 * Lien du complément « ville » du rendu 2027. `CorpsArticle2027` rend un `Link` de
 * `next/link` (pas celui de `@/i18n/navigation`) : le préfixe de langue doit donc être
 * écrit dans l'href, comme pour les autres liens du fichier. Ne sert QUE à ce complément.
 */
export function hrefVilleComplement(region: string, slug: string): string {
  return `/fr/implantations/${region}/${slug}`;
}

/** « formation(s) » ou « formateur(s) » en mot entier du slug (ni « transformation » ni « information »). */
const SUJET_FORMATION = /(^|-)(formations?|formateurs?)(-|$)/;

/**
 * Le complément « ville » : toujours la page implantation ; en plus, pour un article de
 * formation sur une ville qui a une page de référence, la page formation de la ville.
 */
export function lienVilleComplement(
  ville: { readonly region: string; readonly slug: string; readonly nom: string },
  slugArticle: string,
): { href: string; nom: string; formation?: { href: string; ancre: string } } {
  const lien = { href: hrefVilleComplement(ville.region, ville.slug), nom: ville.nom };
  if (!SUJET_FORMATION.test(slugArticle) || !aPageDeReference(ville.slug)) return lien;
  const [formation] = liensReference({ slug: ville.slug, nameFr: ville.nom });
  return {
    ...lien,
    formation: {
      href: `/fr${formation!.href}`,
      ancre: `la formation IA en entreprise ${aVille(ville.nom)}`,
    },
  };
}
