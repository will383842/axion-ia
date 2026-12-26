import { aPageDeReference, aVille, liensReference } from "@/content/villes/page-de-reference";

/**
 * Lien du complément « ville » du rendu 2027. `CorpsArticle2027` rend un `Link` de
 * `next/link` (pas celui de `@/i18n/navigation`) : le préfixe de langue doit donc être
 * écrit dans l'href, comme pour les autres liens du fichier. Ne sert QUE à ce complément.
 */
export function hrefVilleComplement(region: string, slug: string): string {
  return `/fr/implantations/${region}/${slug}`;
}

/**
 * Le lien du complément « ville », adresse et ancre ensemble. Article de formation (slug) sur
 * une ville qui a une page de référence : vers la page formation ; sinon la page implantation.
 */
export function lienVilleComplement(
  ville: { readonly region: string; readonly slug: string; readonly nom: string },
  slugArticle: string,
): { href: string; nom: string; ancre?: string } {
  if (/formation|formateur/.test(slugArticle) && aPageDeReference(ville.slug)) {
    const [formation] = liensReference({ slug: ville.slug, nameFr: ville.nom });
    return {
      href: `/fr${formation!.href}`,
      nom: ville.nom,
      ancre: `la formation IA en entreprise ${aVille(ville.nom)}`,
    };
  }
  return { href: hrefVilleComplement(ville.region, ville.slug), nom: ville.nom };
}
