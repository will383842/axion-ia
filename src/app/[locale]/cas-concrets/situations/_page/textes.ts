/** Libellés d'interface des pages de situation. Tout le reste vient du contenu, affiché tel quel. */
export const CLE_FEUILLE_SITUATION = "cas-situation";

export const TITRES = {
  vecu: { avant: "Ce que vous ", accent: "vivez", apres: "" },
  signaux: { avant: "Les signes à ", accent: "repérer", apres: "" },
  etapes: { avant: "Par où ", accent: "commencer", apres: "" },
  premierPas: { avant: "Votre premier ", accent: "pas", apres: "" },
  limites: { avant: "Ce que l'IA ne règle ", accent: "pas", apres: "" },
  chiffres: { avant: "Les chiffres ", accent: "publics", apres: "" },
  questions: { avant: "Vos ", accent: "questions", apres: "" },
  voisines: { avant: "D'autres situations ", accent: "proches", apres: "" },
} as const;

export const etapeSur = (n: number, total: number): string => `Étape ${n} sur ${total}`;
