/**
 * JSON-LD de la page fondateur v8 (`/fr/equipe/williams`, interrupteur `equipe.page_fondateur_v2`).
 *
 * UN seul `@graph` : Person · ProfilePage · Organization (référence) · BreadcrumbList · FAQPage.
 * Règles du plan F1 (§ 2) et du cahier D (§ 3) :
 *  - `@id` du Person = `FOUNDER_PERSON_ID` (jamais une autre forme) ; jobTitle = `FOUNDER.jobTitleFr` ;
 *  - sameAs = profils réels de `brand.ts` (+ `sameAsPlus` seulement s'ils sont renseignés) ;
 *  - FAQPage = EXACTEMENT les Q/R visibles ; `dateModified` = la date visible « Mis à jour le » ;
 *  - aucun `award`, `alumniOf`, `telephone`, `address` ; aucun champ vide ; aucun fait inventé :
 *    un contenu fourni (médias, certifications) n'entre ici que s'il est affiché sur la page.
 *
 * Éteint, rien de ceci n'est émis : `williams-person.ts` reste la source de la page actuelle.
 */

import { FOUNDER, FOUNDER_PERSON_ID, founderUrl } from "@/lib/brand";
import { COORDONNEES_PUBLIQUES } from "@/lib/identite-legale-ssot";
import { urlContactLicenceImages, urlLicenceDesImages } from "@/lib/licence-images";
import { buildBreadcrumbNode, SITE_URL } from "@/lib/seo";
import { buildSpeakableSpecification } from "@/lib/seo/speakable-universal";
import { WILLIAMS_PHOTO_URL } from "@/lib/seo/williams-person";
import { FONDATEUR_V8, type QrFondateur } from "@/content/equipe/fondateur-v8";
import type { ContenuFondateur } from "@/lib/equipe/fondateur/contenu-provisoire";

/** `knowsAbout` recentré sur le métier (cahier D § 3). */
export const KNOWS_ABOUT_FONDATEUR = [
  "Productivité des entreprises",
  "Rentabilité des entreprises",
  "Automatisation des processus métier",
  "Agents IA et assistants métier",
  "Intégration de l'IA aux CRM et ERP",
  "Souveraineté des données et hébergement en Union européenne",
] as const;

export interface EntreeGrapheFondateur {
  contenu: ContenuFondateur;
  faq: ReadonlyArray<QrFondateur>;
  /** ISO ; la même valeur que la date affichée et que le `lastmod` du plan du site. */
  dateModified: string;
}

/** Date de modification de la page v2 : la plus récente des dates connues. */
export function dateModifieeFondateur(dates: ReadonlyArray<string | Date | null>): string {
  const ms = dates
    .filter((d): d is string | Date => d !== null)
    .map((d) => new Date(d).getTime())
    .filter((n) => Number.isFinite(n));
  return new Date(Math.max(...ms)).toISOString();
}

export function buildGrapheFondateur({
  contenu,
  faq,
  dateModified,
}: EntreeGrapheFondateur): Array<Record<string, unknown>> {
  const url = founderUrl();
  const imageId = `${url}#portrait`;
  const sameAs = [...FOUNDER.profilsSociaux, ...(contenu.sameAsPlus ?? [])].filter(
    (v, i, t) => t.indexOf(v) === i,
  );
  const certificationsObtenues = (contenu.certifications ?? []).filter(
    (c) => c.statut === "obtenue",
  );

  const person: Record<string, unknown> = {
    "@type": "Person",
    "@id": FOUNDER_PERSON_ID,
    name: FOUNDER.fullName,
    givenName: "Williams",
    familyName: "Jullin",
    jobTitle: FOUNDER.jobTitleFr,
    description: FONDATEUR_V8.descriptionPerson,
    disambiguatingDescription: `${FOUNDER.jobTitleFr}, dirige une équipe de collaborateurs et de spécialistes`,
    url,
    mainEntityOfPage: { "@id": `${url}#profilepage` },
    image: {
      "@type": "ImageObject",
      "@id": imageId,
      url: WILLIAMS_PHOTO_URL,
      contentUrl: WILLIAMS_PHOTO_URL,
      width: 2048,
      height: 2048,
      caption: `${FOUNDER.fullName}, ${FOUNDER.jobTitleFr}`,
      creator: { "@id": `${SITE_URL}/#organization` },
      creditText: "Axion-IA.com",
      copyrightNotice: "© AXION IA SAS",
      // Tous droits réservés : la licence renvoie aux mentions légales, l'acquisition au contact.
      license: urlLicenceDesImages(),
      acquireLicensePage: urlContactLicenceImages(),
    },
    sameAs,
    worksFor: { "@id": `${SITE_URL}/#organization` },
    knowsAbout: [...KNOWS_ABOUT_FONDATEUR],
    knowsLanguage: ["fr", "en"],
    hasOccupation: {
      "@type": "Occupation",
      name: "Dirigeant d'entreprise",
      occupationLocation: { "@type": "Country", name: "France" },
    },
    workLocation: { "@type": "Country", name: "France" },
  };
  if (certificationsObtenues.length > 0) {
    person.hasCredential = certificationsObtenues.map((c) => ({
      "@type": "EducationalOccupationalCredential",
      name: c.nom,
    }));
  }
  if (contenu.medias && contenu.medias.length > 0) {
    person.subjectOf = contenu.medias.map((m) => ({
      "@type": "CreativeWork",
      name: m.titre,
      url: m.url,
    }));
  }

  return [
    person,
    {
      "@type": "ProfilePage",
      "@id": `${url}#profilepage`,
      url,
      inLanguage: "fr",
      name: FONDATEUR_V8.titreSeo,
      description: FONDATEUR_V8.metaDescription,
      dateModified,
      isPartOf: { "@type": "WebSite", "@id": `${SITE_URL}/#website` },
      about: { "@id": FOUNDER_PERSON_ID },
      mainEntity: { "@id": FOUNDER_PERSON_ID },
      primaryImageOfPage: { "@id": imageId },
      breadcrumb: { "@id": `${url}#breadcrumb` },
      publisher: { "@id": `${SITE_URL}/#organization` },
      speakable: buildSpeakableSpecification({ selectors: ["[data-answer]"] }),
    },
    {
      // Référence : le nœud complet (nom, logo, raison sociale) est émis par le gabarit du site.
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      founder: { "@id": FOUNDER_PERSON_ID },
      sameAs: [COORDONNEES_PUBLIQUES.linkedinEntreprise],
    },
    buildBreadcrumbNode([
      { name: "Accueil", url: `${SITE_URL}/fr` },
      { name: "Équipe", url: `${SITE_URL}/fr/equipe` },
      { name: FOUNDER.fullName, url },
    ]),
    {
      "@type": "FAQPage",
      "@id": `${url}#faq`,
      mainEntity: faq.map((q) => ({
        "@type": "Question",
        name: q.question,
        acceptedAnswer: { "@type": "Answer", text: q.reponse },
      })),
    },
  ];
}
