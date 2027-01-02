import { idImage, imageObject } from "@/components/affiches/jsonld";
import { LARGEUR_JPEG_DESSIN, hauteurJpegDessin, srcJpegDessin } from "@/content/catalogue-dessins";
import { SITE_URL, buildCollectionPageJsonLd, buildItemListJsonLd } from "@/lib/seo";
import { DATE_MAJ_ISO, DESSINS_LEGENDES, HERO, META, PAGES_OFFRES } from "./contenu-2027";

/** Zones lisibles à voix haute : chaque sélecteur désigne un élément rendu. */
const SELECTEURS_LUS = ["#hero-heading", "[data-en-bref]"] as const;

const liste = (name: string, items: ReadonlyArray<{ nom: string; href: string }>) =>
  buildItemListJsonLd({
    locale: "fr",
    path: "/catalogue",
    name,
    items: items.map((i, n) => ({ position: n + 1, name: i.nom, url: `${SITE_URL}${i.href}` })),
  });

/**
 * JSON-LD du catalogue : CollectionPage et une ItemList (les offres). Ni Course, ni Service, ni Offer : ils
 * vivent sur leurs pages. Un ImageObject par dessin porteur d'information (licence et crédit comme les affiches). Le
 * fil d'Ariane et la FAQ portent leur propre JSON-LD (composants du socle).
 */
export function grapheCatalogue2027(): Array<Record<string, unknown>> {
  const dansLaPage = { isPartOf: { "@id": `${SITE_URL}/fr/catalogue#collectionpage` } };
  const images = DESSINS_LEGENDES.map(({ d, legende, principale }) => ({
    ...imageObject({
      src: srcJpegDessin(d),
      nom: d.titre,
      alt: d.alt,
      legende,
      largeur: LARGEUR_JPEG_DESSIN,
      hauteur: hauteurJpegDessin(d),
      principale: principale === true,
    }),
    ...dansLaPage,
  }));
  return [
    buildCollectionPageJsonLd({
      locale: "fr",
      path: "/catalogue",
      name: `${HERO.h1.avant}${HERO.h1.accent}`,
      description: META.description,
      dateModified: DATE_MAJ_ISO,
      speakable: { selectors: SELECTEURS_LUS },
      breadcrumb: { "@id": `${SITE_URL}/fr/catalogue#breadcrumb` },
      hasPart: images.map((i) => ({ "@id": i["@id"] })),
      extra: { primaryImageOfPage: { "@id": idImage(srcJpegDessin(DESSINS_LEGENDES[0]!.d)) } },
    }),
    liste("Les offres Axion-IA.com", PAGES_OFFRES),
    ...images,
  ] as Array<Record<string, unknown>>;
}
