/**
 * Page d'ensemble « Ce que l'IA fait pour vous », version 2027 : textes de référence (métadonnées, titre, « En bref », questions).
 * Source : maquette `44-cas-usage/maquette-hub.html` (dépôt des plans) et sa fiche SEO. Le corps (`Corps.tsx`) reprend le HTML de la maquette ;
 * ce fichier porte ce que les tests et le JSON-LD relisent : la FAQ visible est la MÊME liste que le FAQPage.
 * Les faits sont LUS du code (prix : `pricing.ts`, règle : `journee-ia-commun.ts`), jamais retapés.
 */
import { PRIX_HT } from "./commun";

export const CHEMIN = "/ce-que-l-ia-fait";
export const TITRE_META = "Ce que l’IA fait pour votre entreprise · Axion-IA.com";
export const TITRE_PARTAGE = "Ce que l’IA fait pour votre entreprise";
export const DESCRIPTION_META =
  "Des tâches précises de votre entreprise, association ou collectivité : ce que l’IA prépare, ce que vous validez. Exemples types, par fonction et secteur.";
export const H1 = "Ce que l’IA fait pour vous, et ce que vous y gagnez";
export const EN_BREF =
  "Axion-IA.com montre, sur données fictives, ce que l’IA prépare pour les entreprises, associations et collectivités partout en France : e-mails, appels d’offres, chiffres. Vous validez avant tout envoi. Trois cas à lire, tâche par tâche.";
export const IMAGE_PARTAGE = {
  url: "/images/cas/ce-que-l-ia-fait-1200x630.jpg",
  type: "image/jpeg",
  largeur: 1200,
  hauteur: 630,
  alt: "Schéma : quatre tâches préparées par l’IA (e-mails triés, appels d’offres repérés, chiffres à jour, réponses préparées), chacune à valider par vous.",
} as const;

/** Questions visibles (texte du `<details>`) = questions du FAQPage. */
export const FAQ: ReadonlyArray<{ q: string; r: string }> = [
  {
    q: "Que fait l’IA pour mon entreprise ?",
    r: `Pour votre entreprise, l’IA prépare des tâches précises : un brouillon de réponse, une fiche de synthèse ou un tableau à jour. Vous relisez, corrigez ou refusez, et rien ne part sans votre accord. Trois exemples types, sur données fictives, le montrent.`,
  },
  {
    q: "Ces exemples sont-ils réels ?",
    r: `Non, ce sont des exemples types, écrits à partir de situations courantes, avec des données fictives annoncées comme telles. Les noms, comme la facture 2026-118 ou la mairie de Fictiville, sont inventés. Aucun témoignage n’est inventé, et un exemple n’est jamais une promesse de résultat chez vous.`,
  },
  {
    q: "L’IA décide-t-elle à ma place ?",
    r: `Non, l’IA ne décide pas à votre place : elle prépare, vous validez. Un brouillon, une fiche ou un tableau vous est présenté, et rien ne part sans votre accord. Vous pouvez corriger, refuser ou demander une autre version. Les décisions, les envois et les engagements restent toujours les vôtres.`,
  },
  {
    q: "Combien coûte la mise en place ?",
    r: `La mise en place de l’IA commence par la Journée IA, à ${PRIX_HT}. Sa règle de remboursement et sa condition figurent dans le bloc « Par où commencer » de cette page. Chaque tâche est ensuite mise en place sur devis écrit, selon vos outils, le volume traité et vos règles de validation. Voir les tarifs.`,
  },
];
