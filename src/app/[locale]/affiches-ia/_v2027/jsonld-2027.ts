/**
 * Données structurées de `/fr/affiches-ia` : CollectionPage + ImageGallery et un ImageObject par image, avec licence,
 * créateur et légende visible. `about` = la page liée ; JAMAIS d'`Offer`, de `Product` ni de prix. Le FAQPage vient de
 * `Faq`, le BreadcrumbList de `FilAriane`.
 */
import {
  AFFICHES,
  CHEMIN_AFFICHES,
  DOSSIER_AFFICHES,
  VUE_ENSEMBLE,
  srcAffiche,
  type Affiche,
} from "@/content/affiches";
import { CREDIT_AFFICHES } from "@/content/affiches-credit";
import { urlLicenceDesImages } from "@/lib/licence-images";
import { SITE_URL, buildCollectionPageJsonLd } from "@/lib/seo";

import { DESCRIPTION_META, TITRE_META } from "./contenu-2027";

const URL_PAGE = `${SITE_URL}/fr${CHEMIN_AFFICHES}`;
const ORGANISATION = { "@id": `${SITE_URL}/#organization` } as const;
const idImage = (src: string) => `${SITE_URL}${src}#image`;

/** Offres dont la page porte déjà un `Service` identifié : on y renvoie. Les autres : la page liée. */
const SERVICES: ReadonlySet<string> = new Set(["/journee-ia", "/un-a-un", "/implementation"]);

export function aboutDe(a: Affiche) {
  const url = `${SITE_URL}/fr${a.lien.chemin}`;
  return SERVICES.has(a.lien.chemin)
    ? { "@id": `${url}#service` }
    : { "@type": "WebPage", url, name: a.lien.nom };
}

interface Noeud {
  src: string;
  nom: string;
  alt: string;
  legende: string;
  largeur: number;
  hauteur: number;
  principale?: boolean;
  about?: ReturnType<typeof aboutDe>;
}

function image(n: Noeud) {
  return {
    "@type": "ImageObject",
    "@id": idImage(n.src),
    contentUrl: `${SITE_URL}${n.src}`,
    url: `${SITE_URL}${n.src}`,
    name: n.nom,
    description: n.alt,
    caption: n.legende,
    width: n.largeur,
    height: n.hauteur,
    encodingFormat: "image/jpeg",
    inLanguage: "fr-FR",
    representativeOfPage: n.principale === true,
    license: CREDIT_AFFICHES.licence,
    acquireLicensePage: urlLicenceDesImages(),
    creditText: CREDIT_AFFICHES.credit,
    copyrightNotice: CREDIT_AFFICHES.droits,
    creator: ORGANISATION,
    author: ORGANISATION,
    copyrightHolder: ORGANISATION,
    isPartOf: { "@id": `${URL_PAGE}#collectionpage` },
    ...(n.about ? { about: n.about } : {}),
  };
}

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
    image({
      src: vue,
      nom: VUE_ENSEMBLE.titre,
      alt: VUE_ENSEMBLE.alt,
      legende: VUE_ENSEMBLE.titre,
      largeur: VUE_ENSEMBLE.largeur,
      hauteur: VUE_ENSEMBLE.hauteur,
      principale: true,
    }),
    ...AFFICHES.map((a) =>
      image({
        src: srcAffiche(a),
        nom: a.titre,
        alt: a.alt,
        legende: a.legende,
        largeur: a.largeur,
        hauteur: a.hauteur,
        about: aboutDe(a),
      }),
    ),
  ] as const;
}
