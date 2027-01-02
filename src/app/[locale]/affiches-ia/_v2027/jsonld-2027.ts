/**
 * Données structurées de `/fr/affiches-ia` : CollectionPage + ImageGallery et un ImageObject par image, avec licence,
 * créateur et légende visible. `about` = la page liée ; JAMAIS d'`Offer`, de `Product` ni de prix. Le FAQPage vient de
 * `Faq`, le BreadcrumbList de `FilAriane`.
 */
import { idImage, imageObject, imageObjectAffiche } from "@/components/affiches/jsonld";
import {
  AFFICHES,
  CHEMIN_AFFICHES,
  DOSSIER_AFFICHES,
  VUE_ENSEMBLE,
  srcAffiche,
} from "@/content/affiches";
import { SITE_URL, buildCollectionPageJsonLd } from "@/lib/seo";

import { DESCRIPTION_META, TITRE_META } from "./contenu-2027";

const URL_PAGE = `${SITE_URL}/fr${CHEMIN_AFFICHES}`;
const ORGANISATION = { "@id": `${SITE_URL}/#organization` } as const;
const dansLaPage = { isPartOf: { "@id": `${URL_PAGE}#collectionpage` } } as const;

export function jsonLdAffiches2027() {
  const vue = `${DOSSIER_AFFICHES}/${VUE_ENSEMBLE.fichier}.jpg`;
  const page = buildCollectionPageJsonLd({
    locale: "fr",
    path: CHEMIN_AFFICHES,
    name: TITRE_META,
    description: DESCRIPTION_META,
    inLanguage: "fr-FR",
    about: ORGANISATION,
    breadcrumb: { "@id": `${URL_PAGE}#breadcrumb` },
    speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
    hasPart: AFFICHES.map((a) => ({ "@id": idImage(srcAffiche(a)) })),
    extra: { primaryImageOfPage: { "@id": idImage(vue) } },
  });
  return [
    { ...page, "@type": ["CollectionPage", "ImageGallery"] },
    {
      ...imageObject({
        src: vue,
        nom: VUE_ENSEMBLE.titre,
        alt: VUE_ENSEMBLE.alt,
        legende: VUE_ENSEMBLE.titre,
        largeur: VUE_ENSEMBLE.largeur,
        hauteur: VUE_ENSEMBLE.hauteur,
        principale: true,
      }),
      ...dansLaPage,
    },
    ...AFFICHES.map((a) => ({ ...imageObjectAffiche(a), ...dansLaPage })),
  ] as const;
}
