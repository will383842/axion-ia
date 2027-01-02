/**
 * `ImageObject` d'une affiche, le même sur `/fr/affiches-ia` et sur la page liée : même `@id`, même `contentUrl`.
 * `about` = la page liée ; jamais d'`Offer`, de `Product` ni de prix.
 */
import { srcAffiche, type Affiche } from "@/content/affiches";
import { CREDIT_AFFICHES } from "@/content/affiches-credit";
import { urlLicenceDesImages } from "@/lib/licence-images";
import { SITE_URL } from "@/lib/seo";

const ORGANISATION = { "@id": `${SITE_URL}/#organization` } as const;
export const idImage = (src: string) => `${SITE_URL}${src}#image`;

/** Offres dont la page porte déjà un `Service` identifié : on y renvoie. Les autres : la page liée. */
const SERVICES: ReadonlySet<string> = new Set(["/journee-ia", "/un-a-un", "/implementation"]);

export function aboutDe(a: Affiche) {
  const url = `${SITE_URL}/fr${a.lien.chemin}`;
  return SERVICES.has(a.lien.chemin)
    ? { "@id": `${url}#service` }
    : { "@type": "WebPage", url, name: a.lien.nom };
}

export interface NoeudImage {
  src: string;
  nom: string;
  alt: string;
  legende: string;
  largeur: number;
  hauteur: number;
  principale?: boolean;
}

export function imageObject(n: NoeudImage) {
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
  };
}

export const imageObjectAffiche = (a: Affiche) => ({
  ...imageObject({
    src: srcAffiche(a),
    nom: a.titre,
    alt: a.alt,
    legende: a.legende,
    largeur: a.largeur,
    hauteur: a.hauteur,
  }),
  about: aboutDe(a),
});
