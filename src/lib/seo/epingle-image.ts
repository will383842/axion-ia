/**
 * JSON-LD `ImageObject` d'une infographie d'épingle affichée sur une page (lot S-3, plan § 4.1).
 *
 * Un constructeur À PART : il ne modifie ni n'appelle `buildImageObjectJsonLd` (`@/lib/seo`), dont
 * `acquireLicensePage` mène aux CGV et dont `copyrightNotice` porte une année en dur. Il n'importe
 * que des modules légers (`brand`, `site-url`, `identite-legale-ssot`) : jamais le graphe SEO entier.
 *
 * Trois cas, UNE règle de licence, la même dans l'`ImageObject`, le sitemap (`image:license`, lot S-4)
 * et le XMP (`WebStatement`, lot S-2) :
 *  - image maison sans personne : CC BY 4.0, détenteur = raison sociale du SSOT ;
 *  - image où apparaît Williams : « tous droits réservés » — `license` = la page de licence du site ;
 *  - image de tiers (fond Unsplash) : licence d'Unsplash, photographe crédité, JAMAIS CC BY 4.0 ni
 *    « détenue par la société ».
 *
 * Aucune mention du procédé de création (ni `isBasedOn`, ni `digitalSourceType`) : règle de la
 * banque d'images (`image-seo.service.ts`). Aucune année dans `copyrightNotice`.
 */
import { FOUNDER, FOUNDER_PERSON_ID, founderUrl } from "@/lib/brand";
import { IDENTITE_LEGALE } from "@/lib/identite-legale-ssot";
import {
  URL_LICENCE_CC_BY_4,
  URL_LICENCE_UNSPLASH_SITE,
  urlLicenceDesImages,
} from "@/lib/licence-images";
import { SITE_URL } from "@/lib/site-url";
import type { InfographieAffichee } from "@/server/epingles/affichage";

type Noeud = Record<string, unknown>;

/** `@id` de l'image : `<page>#infographie-<visuelId>` (suffixe `-<index>` au-delà de la première). */
export function idImageEpingle(i: Pick<InfographieAffichee, "chemin" | "visuelId" | "index">) {
  const racine = SITE_URL.replace(/\/+$/, "");
  const suffixe = i.index > 0 ? `-${i.index}` : "";
  return `${racine}${i.chemin}#infographie-${i.visuelId}${suffixe}`;
}

export function buildEpingleImageObject(i: InfographieAffichee): Noeud {
  const racine = SITE_URL.replace(/\/+$/, "");
  const nom = IDENTITE_LEGALE.legalName;
  const organisation = { "@id": `${racine}/#organization` };
  const williams = {
    "@type": "Person",
    "@id": FOUNDER_PERSON_ID,
    name: FOUNDER.fullName,
    url: founderUrl(),
  };

  const commun: Noeud = {
    "@context": "https://schema.org",
    "@type": "ImageObject",
    "@id": idImageEpingle(i),
    contentUrl: i.src,
    url: i.src,
    width: i.largeur,
    height: i.hauteur,
    encodingFormat: "image/webp",
    caption: i.legende,
    description: i.texteAlt,
    inLanguage: "fr",
    uploadDate: i.recueLe,
    isPartOf: { "@id": `${racine}${i.chemin}` },
  };

  let licence: Noeud;
  if (i.licence === "unsplash") {
    const photographe: Noeud = {
      "@type": "Person",
      name: i.photographe,
      ...(i.urlPhotographe ? { url: i.urlPhotographe } : {}),
    };
    licence = {
      license: URL_LICENCE_UNSPLASH_SITE,
      acquireLicensePage: i.urlPhoto ?? URL_LICENCE_UNSPLASH_SITE,
      creditText: `Photo : ${i.photographe} / Unsplash`,
      copyrightNotice: `© ${i.photographe}`,
      creator: photographe,
      copyrightHolder: photographe,
      // La mise en page (le texte et le dessin autour de la photo) reste celle de la société.
      contributor: { "@id": FOUNDER_PERSON_ID },
    };
  } else if (i.licence === "all-rights-reserved") {
    licence = {
      license: urlLicenceDesImages(),
      acquireLicensePage: urlLicenceDesImages(),
      creditText: nom,
      copyrightNotice: `© ${nom} — tous droits réservés`,
      author: williams,
      creator: organisation,
      copyrightHolder: organisation,
    };
  } else {
    licence = {
      license: URL_LICENCE_CC_BY_4,
      acquireLicensePage: urlLicenceDesImages(),
      creditText: nom,
      copyrightNotice: `© ${nom} — CC BY 4.0`,
      author: williams,
      creator: organisation,
      copyrightHolder: organisation,
    };
  }

  const sujet: Noeud = i.personne === "williams" ? { about: { "@id": FOUNDER_PERSON_ID } } : {};
  return { ...commun, ...licence, ...sujet };
}
