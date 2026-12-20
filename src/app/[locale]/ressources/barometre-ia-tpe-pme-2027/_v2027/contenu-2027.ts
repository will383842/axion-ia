/**
 * Libellés courts de la maquette du 19/12 (baromètre). Les nombres de ces libellés sont ceux des sources de
 * `src/content/barometre-2027/donnees.ts` ; le détail long, lui, est lu dans ce fichier de données.
 */
export const LIBELLES_CLES_2027: readonly string[] = [
  "des TPE et PME utilisent l’IA, contre 13 % en 2024",
  "des TPE, puis des PME, utilisent l’IA",
  "en France, 19,95 % en Europe (10 personnes ou plus)",
  "créent textes, voix ou images : premier usage",
  "des utilisatrices jugent l’impact positif",
];

export const ECARTS_2027: ReadonlyArray<{ valeur: string; libelle: string }> = [
  { valeur: "57 % contre 25 %", libelle: "dirigeant de moins de 30 ans, contre plus de 71 ans" },
  { valeur: "53 % contre 20 %", libelle: "dirigeant Bac+3 et plus, contre sous le Bac" },
  { valeur: "48 % contre 33 %", libelle: "clientèle d’entreprises, contre particuliers" },
];

export const VOISINS_2027: ReadonlyArray<{ valeur: string; libelle: string }> = [
  { valeur: "51 %", libelle: "des utilisatrices ont des compétences en IA" },
  { valeur: "53 %", libelle: "des dirigeants craignent la perte de données" },
  { valeur: "71 %", libelle: "voient un bénéfice réel au numérique" },
  { valeur: "33 %", libelle: "n’ont rien dépensé pour le numérique" },
];

export const TITRE_EUROPE_2027 =
  "France : 18,16 % en 2025, sous l’Europe (19,95 %). L’écart se joue chez les entreprises de 10 à 49 personnes.";

export const INTRO_AVANCE_2027 =
  "Vos concurrents s’équipent : là où l’IA prépare les tâches répétitives, la même équipe produit plus. Ces enseignements décrivent des tendances observées, pas un gain promis.";

/** Texte du lien de la table des sources, par identifiant de source. */
export const LIEN_SOURCE_2027: Readonly<Record<string, string>> = {
  "france-num-synthese": "France Num (synthèse)",
  "france-num-rapport": "France Num (rapport complet)",
  "eurostat-isoc-eb-ai": "Eurostat (isoc_eb_ai)",
};
