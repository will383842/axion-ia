/**
 * SEO et GEO des pages de situation : adresses, titre, image et données structurées, TIRÉS DU CONTENU. Module pur.
 * Tout ce qui est balisé est affiché, dans les mêmes mots. Jamais `Review`, `HowTo` ni étude de client.
 */
import { SITE_URL } from "@/lib/site-url";

import { AUTEUR_CAS } from "./enrichi";
import {
  ORGANISATION_ID,
  URL_HUB,
  titreMeta,
  urlCas,
  type DatesPage,
  type ImagePartage,
} from "./seo";
import type { PartieAffichee, Situation } from "./situations";

export const cheminSituation = (slug: string): string => `/cas-concrets/situations/${slug}`;
export const urlSituation = (slug: string): string => `${SITE_URL}/fr${cheminSituation(slug)}`;

/** Titre d'onglet : la question, suivie de la marque si l'ensemble tient (même règle que les cas). */
export const titreSituation = (s: Pick<Situation, "titre_question">): string =>
  titreMeta({ titre: s.titre_question });

/** Image de l'exemple (1 200 × 630), fabriquée à partir des données fictives de la page. */
export const cheminImageSituation = (slug: string): string =>
  `/images/cas-concrets/situations/${slug}.png`;

export const imageSituation = (s: Pick<Situation, "slug" | "image">): ImagePartage => ({
  url: `${SITE_URL}${cheminImageSituation(s.slug)}`,
  largeur: 1200,
  hauteur: 630,
  alt: s.image.alt,
});

type Noeud = Record<string, unknown>;

/** Graphe JSON-LD de la page. Le `BreadcrumbList` est émis par `FilAriane` (même `@id`), une seule fois. */
export function jsonLdSituation(
  s: Situation,
  parties: ReadonlyArray<PartieAffichee>,
  dates: DatesPage,
): ReadonlyArray<Noeud> {
  const url = urlSituation(s.slug);
  const image = imageSituation(s);
  const cas = parties.flatMap((p) => p.cas.map((c) => c.cas));
  return [
    {
      "@type": "CollectionPage",
      "@id": `${url}#collectionpage`,
      url,
      name: s.titre_question,
      description: s.reponse_directe,
      disambiguatingDescription: s.mention,
      inLanguage: "fr-FR",
      isPartOf: { "@id": `${URL_HUB}#collectionpage` },
      breadcrumb: { "@id": `${url}#breadcrumb` },
      primaryImageOfPage: { "@id": `${url}#image` },
      datePublished: dates.publication,
      dateModified: dates.modification,
      author: {
        "@type": "Person",
        "@id": AUTEUR_CAS.id,
        name: AUTEUR_CAS.nom,
        url: AUTEUR_CAS.url,
      },
      publisher: { "@id": ORGANISATION_ID },
      about: {
        "@type": "DefinedTerm",
        "@id": `${url}#definition`,
        name: s.requete_principale,
        description: s.definition,
      },
      mainEntity: { "@id": `${url}#liste` },
      hasPart: {
        "@type": "Table",
        "@id": `${url}#exemple`,
        name: s.exemple.tableau.titre,
        cssSelector: "#cs-tableau",
      },
      speakable: {
        "@type": "SpeakableSpecification",
        cssSelector: ["#hero-heading", "[data-en-bref]", "[data-definition]"],
      },
      ...(s.chiffres_publics.length > 0
        ? {
            citation: s.chiffres_publics.map((c) => ({
              "@type": "CreativeWork",
              name: c.document,
              url: c.url,
              datePublished: c.date,
              // Source TIERCE : créditée en texte, jamais avec l'@id d'Axion-IA.com.
              creditText: c.organisme,
            })),
          }
        : {}),
    },
    {
      "@type": "ItemList",
      "@id": `${url}#liste`,
      numberOfItems: cas.length,
      itemListElement: cas.map((c, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: c.titre,
        url: urlCas(c.slug),
      })),
    },
    {
      "@type": "ImageObject",
      "@id": `${url}#image`,
      url: image.url,
      contentUrl: image.url,
      encodingFormat: "image/png",
      width: image.largeur,
      height: image.hauteur,
      caption: s.image.legende,
      description: image.alt,
    },
    {
      "@type": "FAQPage",
      "@id": `${url}#faq`,
      inLanguage: "fr-FR",
      dateModified: dates.modification,
      publisher: { "@id": ORGANISATION_ID },
      mainEntity: s.questions.map((q) => ({
        "@type": "Question",
        name: q.question,
        acceptedAnswer: { "@type": "Answer", text: q.reponse },
      })),
    },
  ];
}
