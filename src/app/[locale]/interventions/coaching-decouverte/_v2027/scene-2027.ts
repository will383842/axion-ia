/**
 * Textes du visuel et des sections propres à /fr/interventions/coaching-decouverte v2027 (vague 2, 22/12/2026).
 * Le schéma « la semaine du poste » ne porte AUCUN chiffre : c'est un exemple dessiné, pas un résultat promis.
 */
export const SEMAINE = {
  titre: "La semaine d’un poste",
  mention: "Exemple",
  taches: ["Saisie", "E-mails", "Relances", "Comptes rendus"],
  dossiers: "Vos dossiers",
  legende: "Tâches qui reviennent",
  avant: {
    libelle: "Avant",
    lecture: "Avant : les tâches qui reviennent occupent presque toute la semaine",
  },
  apres: {
    libelle: "Après",
    lecture: "Après : les tâches qui reviennent sont allégées, les dossiers prennent la place",
  },
} as const;

export const SUITE_DECOUVERTE = {
  emporte: "Tout est écrit, à votre nom, prêt à resservir le lendemain.",
  objectif: {
    gras: "L’objectif : plus d’activité avec la même équipe.",
    suite: "L’IA n’est que le moyen ; ce qui marche sur un poste peut s’étendre aux autres.",
  },
} as const;
