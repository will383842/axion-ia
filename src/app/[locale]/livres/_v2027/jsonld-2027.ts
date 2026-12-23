/**
 * JSON-LD du hub des livres v2027 : `CollectionPage` + `ItemList` des fiches (ajout : l'ancienne page n'émettait
 * que le fil d'Ariane, qui reste émis par `FilAriane`). Chaque livre est cité par l'`@id` de sa fiche (`#book`),
 * jamais redécrit : la description complète vit sur la fiche (`buildLivreJsonLd`).
 */
import { LIVRES } from "@/content/livres";
import { BRAND } from "@/lib/brand";
import { livreUrl } from "@/lib/seo/livre-jsonld";

import { H1_TEXTE, REPONSE_HUB } from "./contenu-2027";

export function jsonLdHubLivres2027(): Array<Record<string, unknown>> {
  const url = `${BRAND.url}/fr/livres`;
  return [
    {
      "@type": "CollectionPage",
      "@id": `${url}#page`,
      url,
      name: H1_TEXTE,
      description: REPONSE_HUB,
      inLanguage: "fr",
      isPartOf: { "@id": `${BRAND.url}/#website` },
      publisher: { "@id": `${BRAND.url}/#organization` },
      mainEntity: { "@id": `${url}#liste` },
    },
    {
      "@type": "ItemList",
      "@id": `${url}#liste`,
      name: H1_TEXTE,
      numberOfItems: LIVRES.length,
      itemListElement: LIVRES.map((livre, i) => ({
        "@type": "ListItem",
        position: i + 1,
        url: livreUrl(livre),
        name: `${livre.title} : ${livre.subtitle}`,
      })),
    },
  ];
}
