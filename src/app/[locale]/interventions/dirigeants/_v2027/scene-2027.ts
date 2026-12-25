/**
 * Textes propres à /fr/interventions/dirigeants v2027 (vague 2, 22/12/2026) : le tableau de bord du premier écran.
 * Les cadrans ne portent AUCUNE valeur : ils montrent ce qu'on regarde ensemble, pas un résultat promis.
 */
export const TABLEAU = {
  titre: "Ce qu’on regarde ensemble",
  mention: "Vos comptes",
  cadrans: [
    { nom: "Marges", sens: "hausse", lecture: "à faire monter" },
    { nom: "Charges de personnel", sens: "baisse", lecture: "à alléger" },
    { nom: "Chiffre d’affaires", sens: "hausse", lecture: "à faire monter" },
  ],
  priorites: "Vos priorités, classées",
  pastille: { gras: "1 dirigeant", suite: "1 journée" },
  lieu: "Partout en France",
} as const;

export const REFERENCE = {
  surtitre: "Le format de référence",
  suite: "Voir la Vision IA stratégique",
} as const;

export const OBJECTIF_DIRIGEANTS = {
  gras: "On part de vos comptes et du fonctionnement réel de l’entreprise.",
  suite: "L’IA et les automatisations ne sont que des moyens.",
} as const;
