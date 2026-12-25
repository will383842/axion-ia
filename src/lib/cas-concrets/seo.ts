/**
 * SEO et GEO des cas concrets : titres, descriptions et données structurées, TIRÉS DU CAS (rien de réécrit).
 * Module pur. Norme : NORME-SEO-GEO-PAGE (N5, N6, N13, N15 à N17, N19) et consigne du 22/12.
 *
 * Types émis : `WebPage` + `Article` (jamais `HowTo`, `Review` ni `AggregateRating`), `FAQPage` seulement si le cas a
 * des questions AFFICHÉES, image de partage 1 200 × 630. `Organization` et `WebSite` ne sont jamais redéclarés : ils
 * sont cités par `@id` (le nom du site reste celui du layout).
 */
import { SITE_URL } from "@/lib/site-url";

import { altScene, sceneDuDecor, type Scene } from "./decors";
import { AUTEUR_CAS, cheminImageExemple } from "./enrichi";
import { NOM_GAIN } from "./facettes";
import type { CarteCas } from "./liste";
import type { CasConcret, CasEnrichi } from "./types";

export const MARQUE = "Axion-IA.com";
export const SUFFIXE_TITRE = ` · ${MARQUE}`;
export const TITRE_MAX = 60;

/** Mention obligatoire, bien visible sur chaque page de cas (guide v2, 22/12). Mot pour mot. */
export const MENTION_EXEMPLE = "Exemple type, non tiré d'un client réel";

export const ORGANISATION_ID = `${SITE_URL}/#organization`;
export const SITE_ID = `${SITE_URL}/#website`;

export const cheminCas = (slug: string): string => `/cas-concrets/${slug}`;
export const urlCas = (slug: string): string => `${SITE_URL}/fr${cheminCas(slug)}`;
export const URL_HUB = `${SITE_URL}/fr/cas-concrets`;

type Enrichi = CasEnrichi | null | undefined;

/** Le titre de la page (H1, `name`, `headline`) : la question du contenu enrichi, sinon le titre du cas. */
export const titrePage = (cas: Pick<CasConcret, "titre">, enrichi?: Enrichi): string =>
  enrichi?.titre_question ?? cas.titre;

/**
 * Titre de l'onglet : le titre de la page, suivi de la marque si l'ensemble tient en 60 caractères.
 * Avec un contenu enrichi, c'est la même question que le H1 (65 caractères au plus par le schéma : jamais coupée).
 */
export function titreMeta(cas: Pick<CasConcret, "titre">, enrichi?: Enrichi): string {
  const titre = titrePage(cas, enrichi);
  const avecMarque = `${titre}${SUFFIXE_TITRE}`;
  return avecMarque.length <= TITRE_MAX ? avecMarque : titre;
}

/** Description : celle du contenu enrichi, sinon le résumé court du cas, tel quel. */
export function descriptionMeta(cas: Pick<CasConcret, "resume_court">, enrichi?: Enrichi): string {
  return enrichi?.meta_description ?? cas.resume_court;
}

export interface ImagePartage {
  url: string;
  largeur: 1200;
  hauteur: 630;
  alt: string;
}

/** Image de partage : une par scène (1 200 × 630, PNG), dans `public/images/cas-concrets/`. */
export const cheminImageScene = (scene: Scene): string =>
  `/images/cas-concrets/partage-${scene}-1200x630.png`;

/**
 * Image de la page (partage, JSON-LD, plan du site). Avec un contenu enrichi : l'image de l'exemple, fabriquée
 * à partir des données fictives de la page, et son texte alternatif. Sinon : l'image de la scène.
 */
export function imagePartage(
  cas: Pick<CasConcret, "decor" | "slug">,
  enrichi?: Enrichi,
): ImagePartage {
  if (enrichi)
    return {
      url: `${SITE_URL}${cheminImageExemple(cas.slug)}`,
      largeur: 1200,
      hauteur: 630,
      alt: enrichi.image.alt,
    };
  return {
    url: `${SITE_URL}${cheminImageScene(sceneDuDecor(cas.decor))}`,
    largeur: 1200,
    hauteur: 630,
    alt: altScene(cas.decor),
  };
}

export interface DatesPage {
  /** AAAA-MM-JJ. */
  publication: string;
  modification: string;
}

type Noeud = Record<string, unknown>;

/**
 * Graphe JSON-LD d'une page de cas. Le fil d'Ariane est émis par le composant `FilAriane` (même `@id`).
 *
 * Tout ce qui est balisé est AFFICHÉ sur la page, dans les mêmes mots. Avec un contenu enrichi :
 * titre = la question (H1), description = la réponse directe, `about` = la définition, `hasPart` = le tableau de la
 * démonstration (son `<caption>`), auteur = la signature. `citation` n'existe QUE si le cas a un chiffre public :
 * `chiffre_public: null` ne produit aucune clé, ni vide ni zéro. Jamais de `reviewedBy`.
 */
export function jsonLdCas(
  cas: CasConcret,
  dates: DatesPage,
  enrichi?: Enrichi,
): ReadonlyArray<Noeud> {
  const url = urlCas(cas.slug);
  const image = imagePartage(cas, enrichi);
  const nom = titrePage(cas, enrichi);
  const description = enrichi?.reponse_directe ?? cas.resume_court;
  const chiffre = enrichi?.chiffre_public ?? null;
  const graphe: Noeud[] = [
    {
      "@type": "WebPage",
      "@id": `${url}#webpage`,
      url,
      name: nom,
      description,
      inLanguage: "fr-FR",
      isPartOf: { "@id": SITE_ID },
      breadcrumb: { "@id": `${url}#breadcrumb` },
      primaryImageOfPage: { "@id": `${url}#image` },
      datePublished: dates.publication,
      dateModified: dates.modification,
      publisher: { "@id": ORGANISATION_ID },
      mainEntity: { "@id": `${url}#article` },
      speakable: {
        "@type": "SpeakableSpecification",
        cssSelector: enrichi
          ? ["#hero-heading", "[data-en-bref]", "[data-definition]"]
          : ["#hero-heading", "[data-en-bref]"],
      },
      ...(enrichi
        ? {
            hasPart: {
              "@type": "Table",
              "@id": `${url}#demonstration`,
              name: enrichi.demonstration.sortie.titre,
              cssSelector: "#cc-demo-tableau",
            },
          }
        : {}),
    },
    {
      "@type": "Article",
      "@id": `${url}#article`,
      headline: nom.slice(0, 110),
      ...(enrichi ? { alternativeHeadline: cas.titre } : {}),
      description,
      // Le cas est un exemple type : on le dit aussi aux moteurs, dans les mots de la page.
      disambiguatingDescription: MENTION_EXEMPLE,
      genre: "Exemple type",
      articleSection: NOM_GAIN[cas.gain_principal],
      inLanguage: "fr-FR",
      mainEntityOfPage: { "@id": `${url}#webpage` },
      image: { "@id": `${url}#image` },
      datePublished: dates.publication,
      dateModified: dates.modification,
      author: enrichi
        ? { "@type": "Person", "@id": AUTEUR_CAS.id, name: AUTEUR_CAS.nom, url: AUTEUR_CAS.url }
        : { "@id": ORGANISATION_ID },
      publisher: { "@id": ORGANISATION_ID },
      isPartOf: { "@id": `${URL_HUB}#collectionpage` },
      ...(enrichi
        ? {
            about: {
              "@type": "DefinedTerm",
              "@id": `${url}#definition`,
              name: enrichi.requete_principale,
              description: enrichi.definition,
            },
          }
        : {}),
      ...(chiffre
        ? {
            citation: {
              "@type": "CreativeWork",
              name: chiffre.titre,
              url: chiffre.url,
              datePublished: chiffre.publie_le,
              // Source TIERCE : créditée en texte, jamais avec l'@id d'Axion-IA.com (nous n'en sommes pas l'éditeur).
              creditText: chiffre.source,
            },
          }
        : {}),
    },
    {
      "@type": "ImageObject",
      "@id": `${url}#image`,
      url: image.url,
      contentUrl: image.url,
      encodingFormat: "image/png",
      width: image.largeur,
      height: image.hauteur,
      caption: enrichi?.image.legende ?? image.alt,
      ...(enrichi ? { description: image.alt } : {}),
    },
  ];
  if (cas.questions.length > 0) {
    graphe.push({
      "@type": "FAQPage",
      "@id": `${url}#faq`,
      inLanguage: "fr-FR",
      dateModified: dates.modification,
      publisher: { "@id": ORGANISATION_ID },
      mainEntity: cas.questions.map((q) => ({
        "@type": "Question",
        name: q.question,
        acceptedAnswer: { "@type": "Answer", text: q.reponse },
      })),
    });
  }
  return graphe;
}

/** Graphe JSON-LD d'une liste (hub ou vue filtrée) : la page et la liste des cas AFFICHÉS sur cette page. */
export function jsonLdListe(entree: {
  url: string;
  nom: string;
  description: string;
  cartes: ReadonlyArray<Pick<CarteCas, "slug" | "titre">>;
  dateModification: string;
  /** Le hub seul porte l'identifiant `#collectionpage` cité par les cas. */
  estLeHub: boolean;
  questions?: ReadonlyArray<{ q: string; r: string }> | undefined;
}): ReadonlyArray<Noeud> {
  const { url } = entree;
  const graphe: Noeud[] = [
    {
      "@type": "CollectionPage",
      "@id": `${url}#collectionpage`,
      url,
      name: entree.nom,
      description: entree.description,
      inLanguage: "fr-FR",
      isPartOf: entree.estLeHub ? { "@id": SITE_ID } : { "@id": `${URL_HUB}#collectionpage` },
      breadcrumb: { "@id": `${url}#breadcrumb` },
      dateModified: entree.dateModification,
      publisher: { "@id": ORGANISATION_ID },
      mainEntity: { "@id": `${url}#liste` },
      ...(entree.estLeHub
        ? {
            speakable: {
              "@type": "SpeakableSpecification",
              cssSelector: ["#hero-heading", "[data-en-bref]"],
            },
          }
        : {}),
    },
    {
      "@type": "ItemList",
      "@id": `${url}#liste`,
      numberOfItems: entree.cartes.length,
      itemListElement: entree.cartes.map((c, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: c.titre,
        url: urlCas(c.slug),
      })),
    },
  ];
  if (entree.questions && entree.questions.length > 0) {
    graphe.push({
      "@type": "FAQPage",
      "@id": `${url}#faq`,
      inLanguage: "fr-FR",
      dateModified: entree.dateModification,
      publisher: { "@id": ORGANISATION_ID },
      mainEntity: entree.questions.map((x) => ({
        "@type": "Question",
        name: x.q,
        acceptedAnswer: { "@type": "Answer", text: x.r },
      })),
    });
  }
  return graphe;
}
