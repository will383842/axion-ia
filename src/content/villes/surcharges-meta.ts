// Surcharges des textes méta de trois villes à fiche locale (SEO méta V2b, F-V2b §1.2).
//
// Textes écrits à la main sur des chiffres déjà publiés dans leur fiche (Urssaf, INSEE).
// Ce module n'importe PAS `@/content/villes` (29 Mo de contenu éditorial) : il ne porte que
// des chaînes, lues par `journee-ia-locale.ts`. Le prix est le jeton `{{PRIX}}` ; aucun montant ni
// délai de rapport n'est écrit (décision du dirigeant, 20/12/2026).
//
// Annecy et Besançon ont une page de référence (`page-de-reference.ts`) : leur titre et leur h1
// visent « Journée IA ». Poitiers n'en a pas et vise « Formation IA ».
//
// ⛔ Aucune phrase ne lit `epci.nom` : une intercommunalité nommée « Grenoble-… » ferait
// apparaître la ville du siège sur la page d'une autre commune.

export interface SurchargeMeta {
  readonly titre: string;
  /** Avec le jeton `{{PRIX}}` : l'appelant le résout. */
  readonly description: string;
  readonly h1: string;
  readonly paragrapheHero: string;
}

export const SURCHARGES_META: Readonly<Record<string, SurchargeMeta>> = {
  poitiers: {
    titre: "Formation IA à Poitiers et Grand Poitiers · Axion-IA.com",
    description: `Poitiers : 2 662 employeurs privés, l’enseignement et la santé en tête par l’emploi. Journée IA dans vos locaux, rapport chiffré. {{PRIX}}.`,
    h1: "Formation IA en entreprise à Poitiers : une journée dans vos locaux",
    paragrapheHero: `À Poitiers, l’enseignement, la santé et l’action sociale privés emploient le plus : 6 052 salariés sur 291 établissements (Urssaf, 2025). La Journée IA se tient dans vos locaux, dans le Grand Poitiers comme ailleurs : nous repérons vos gains le matin, nous formons vos équipes l’après-midi, et le rapport les chiffre.`,
  },
  annecy: {
    titre: "Journée IA à Annecy et Annecy-le-Vieux · Axion-IA.com",
    description: `Journée IA à Annecy, Annecy-le-Vieux et dans le Grand Annecy. Elle se tient dans vos locaux : gains chiffrés en heures et en euros. {{PRIX}}.`,
    h1: "La Journée IA à Annecy : vos gains chiffrés, dans vos locaux",
    paragrapheHero: `Annecy compte 5 343 établissements employeurs privés et 50 913 salariés (Urssaf, fin 2025) ; le commerce arrive en tête par le nombre d’établissements (1 195). La Journée IA se tient dans vos locaux, à Annecy comme à Annecy-le-Vieux : nous repérons vos gains le matin, nous formons vos équipes l’après-midi, et le rapport les chiffre.`,
  },
  besancon: {
    titre: "Journée IA à Besançon, bureaux et ateliers · Axion-IA.com",
    description: `Besançon : 39 209 salariés du privé, services de proximité et industrie technique. Journée IA dans vos locaux, rapport chiffré en euros. {{PRIX}}.`,
    h1: "La Journée IA à Besançon : dans vos bureaux ou vos ateliers",
    paragrapheHero: `Besançon rassemble 3 626 employeurs privés et 39 209 salariés (Urssaf, fin 2025) : des services de proximité et une industrie technique, dont 29 établissements d’équipements électriques, électroniques et informatiques (2 276 salariés). La Journée IA se tient dans vos locaux, bureaux ou ateliers ; le rapport chiffre vos gains.`,
  },
};
