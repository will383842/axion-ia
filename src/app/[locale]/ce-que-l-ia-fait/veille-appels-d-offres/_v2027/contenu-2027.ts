/**
 * Cas « Votre veille d’appels d’offres faite par l’IA, les bons marchés repérés à temps », version 2027 : textes de référence (métadonnées, titre, « En bref », questions).
 * Source : maquette `44-cas-usage/maquette-cas-veille-appels-offres.html` (dépôt des plans) et sa fiche SEO. Le corps (`Corps.tsx`) reprend le HTML de la maquette ;
 * ce fichier porte ce que les tests et le JSON-LD relisent : la FAQ visible est la MÊME liste que le FAQPage.
 * Les faits sont LUS du code (prix : `pricing.ts`, règle : `journee-ia-commun.ts`), jamais retapés.
 */
import { PRIX_HT } from "../../_v2027/commun";

export const CHEMIN = "/ce-que-l-ia-fait/veille-appels-d-offres";
export const TITRE_META = "Veille des appels d’offres avec l’IA · Axion-IA.com";
export const TITRE_PARTAGE = "Veille des appels d’offres avec l’IA";
export const DESCRIPTION_META =
  "Une veille parcourt chaque jour les appels d’offres publiés et garde ceux de votre activité, avec un premier avis : à regarder ou à écarter. Vous décidez.";
export const H1 = "Votre veille d’appels d’offres faite par l’IA, les bons marchés repérés à temps";
export const EN_BREF =
  "Axion-IA.com met en place, pour les entreprises partout en France, une veille : chaque jour, elle garde les appels d’offres de votre activité. Chacun arrive avec un premier avis, à regarder ou à écarter. Vous lisez le dossier et vous décidez.";
export const IMAGE_PARTAGE = {
  url: "/images/cas/veille-appels-d-offres-1200x630.jpg?v=2",
  type: "image/jpeg",
  largeur: 1200,
  hauteur: 630,
  alt: "Schéma : des avis publiés passent par une veille et ressortent en une note, avec pour chacun un premier avis : à regarder ou à écarter.",
} as const;

/** Questions visibles (texte du `<details>`) = questions du FAQPage. */
export const FAQ: ReadonlyArray<{ q: string; r: string }> = [
  {
    q: "Quels sites la veille lit-elle ?",
    r: `La veille lit les sites publics où les acheteurs publient leurs marchés, comme le BOAMP. Les sources à suivre sont à définir avec vous, dans votre fiche d’activité. Un marché publié ailleurs n’est pas repéré. Vous validez cette liste avant la mise en place.`,
  },
  {
    q: "L’IA candidate-t-elle à ma place ?",
    r: `Non, la veille ne candidate pas à votre place : elle s’arrête au repérage. Elle propose un premier avis, « à regarder » ou « à écarter », avec ses raisons. Vous lisez le dossier d’origine, vous tranchez, et la candidature reste votre décision. La préparation de la réponse est un autre sujet, qui se traite à part.`,
  },
  {
    q: "Quelles données dois-je partager ?",
    r: `Les avis publics et votre fiche d’activité suffisent en principe : vous n’avez pas à nous confier de données personnelles. La fiche d’activité décrit votre métier, vos zones et vos mots-clés, pas des personnes ni des chiffres internes. Si vous souhaitez ajouter vos références, nous en parlons ensemble avant : elles ne sont jamais nécessaires.`,
  },
  {
    q: "Combien coûte la veille ?",
    r: `La veille se met en place sur devis écrit, après la Journée IA, qui coûte ${PRIX_HT}. Ce prix ne comprend pas la veille : son devis dépend des sources suivies, des critères de tri et du rythme des notes. Le devis est écrit avant de commencer.`,
  },
];
