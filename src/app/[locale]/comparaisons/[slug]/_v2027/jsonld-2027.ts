import { SITE_URL } from "@/lib/site-url";
import { FOUNDER_PERSON_ID } from "@/lib/brand";
import { buildWebPageJsonLd } from "@/lib/seo";
import { buildPersonWilliamsJsonLd } from "@/lib/seo/williams-person";
import { getComparison } from "@/content/comparaisons";
import { MAJ_COMPARATIFS_2027, FICHES_2027 } from "../../_v2027/contenu-2027";

/**
 * Article + WebPage d'une fiche. Le fil d'Ariane et la FAQ viennent du socle (même source que le texte visible).
 * `author` garde la valeur de l'ancienne page (Person du fondateur, par @id) : changer d'auteur = décision de Williams.
 * `datePublished` absent : date de première mise en ligne inconnue.
 * `Person` de l'ancienne fiche, rebranché : l'auteur cité par `@id` est défini sur la page.
 */
export function jsonLdFiche2027(slug: string) {
  // `workLocation` écarté : son libellé porte le nom de marque sans « .com » (source : `lib/seo/williams-person`).
  const { workLocation: _lieu, ...fondateur } = buildPersonWilliamsJsonLd("fr");
  const c = getComparison(slug);
  const f = FICHES_2027[slug];
  if (!c || !f) return [];
  const url = `${SITE_URL}/fr/comparaisons/${slug}`;
  return [
    {
      "@context": "https://schema.org",
      "@type": "Article",
      "@id": `${url}#article`,
      headline: c.fr.title,
      description: f.bref,
      inLanguage: "fr",
      url,
      dateModified: MAJ_COMPARATIFS_2027,
      author: { "@id": FOUNDER_PERSON_ID },
      publisher: { "@id": `${SITE_URL}/#organization` },
      speakable: { "@type": "SpeakableSpecification", cssSelector: ["[data-en-bref]"] },
    },
    buildWebPageJsonLd({
      locale: "fr",
      path: `/comparaisons/${slug}`,
      name: c.fr.title,
      description: f.bref,
      dateModified: MAJ_COMPARATIFS_2027,
      isPartOf: { "@type": "WebSite", "@id": `${SITE_URL}/#website` },
      speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
    }),
    fondateur,
  ];
}
