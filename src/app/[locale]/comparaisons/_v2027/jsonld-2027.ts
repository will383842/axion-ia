import { buildCollectionPageJsonLd } from "@/lib/seo";
import { SITE_URL } from "@/lib/site-url";
import { COMPARISONS } from "@/content/comparaisons";
import { DESCRIPTION_HUB_2027, MAJ_COMPARATIFS_2027 } from "./contenu-2027";

/** CollectionPage + ItemList des trois comparatifs (mêmes adresses que l'ancienne page). Fil d'Ariane et FAQ : socle. */
export function jsonLdHub2027() {
  const urlHub = `${SITE_URL}/fr/comparaisons`;
  return [
    buildCollectionPageJsonLd({
      locale: "fr",
      path: "/comparaisons",
      name: "Comparatifs IA : que choisir pour votre entreprise ?",
      description: DESCRIPTION_HUB_2027,
      dateModified: MAJ_COMPARATIFS_2027,
      isPartOf: { "@type": "WebSite", name: "Axion-IA.com", url: SITE_URL },
      speakable: { selectors: ["[data-en-bref]"] },
      hasPart: COMPARISONS.map((c) => ({
        "@type": "Article",
        headline: c.fr.title,
        url: `${urlHub}/${c.slug}`,
      })),
    }),
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      "@id": `${urlHub}#liste`,
      name: "Les trois comparatifs",
      numberOfItems: COMPARISONS.length,
      itemListElement: COMPARISONS.map((c, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: c.fr.title,
        url: `${urlHub}/${c.slug}`,
      })),
    },
  ];
}
