import { getFormationsV2ByCategorie } from "@/content/formations/catalog-v2";
import { SITE_URL, buildCollectionPageJsonLd, buildItemListJsonLd } from "@/lib/seo";
import { nomPublic } from "../../_v2027/fiche-donnees";
import { coursFormation2027 } from "../../_v2027/jsonld-2027";
import type { ConfigListe } from "./config-liste";

/**
 * JSON-LD d'une liste : CollectionPage (speakable) + ItemList des formations (une URL chacune).
 * Le fil d'Ariane et la FAQ portent leur propre JSON-LD (composants du socle). Aucun Offer, aucun avis.
 * Puis un `Course` par formation de la liste (rebranché : même nœud et même `@id` que la fiche, sans prix ni durée).
 */
export function grapheListe2027(c: ConfigListe): Array<Record<string, unknown>> {
  const formations = getFormationsV2ByCategorie(c.categorie);
  return [
    buildCollectionPageJsonLd({
      locale: "fr",
      path: c.chemin,
      name: c.h1Texte,
      description: c.description(formations.length),
      dateModified: c.dateIso,
      speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
      breadcrumb: { "@id": `${SITE_URL}/fr${c.chemin}#breadcrumb` },
    }),
    buildItemListJsonLd({
      locale: "fr",
      path: c.chemin,
      name: c.nomJsonLd,
      items: formations.map((f, i) => ({
        position: i + 1,
        name: nomPublic(f),
        url: `${SITE_URL}/fr/formations/${f.slugFr}`,
      })),
    }),
    ...formations.map(coursFormation2027),
  ] as Array<Record<string, unknown>>;
}
