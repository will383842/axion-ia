// Textes de la carte « offre de priorité » (décision du 17/12/2026). Peu de mots, aucune formule de pression ni de
// sanction : « offre », « vous pouvez ». « Axion-IA.com » écrit en entier. Lus par le propriétaire avant mise en ligne.

export const TEXTES_GARDE = {
  offreJusqua: (limite: string) => `Offre ouverte jusqu'à ${limite}`,
  appeler: "Appeler",
  jePrends: "Je prends cette demande",
  siJeNePrendsPas:
    "Si vous ne la prenez pas, Axion-IA.com s'en occupe. Rien d'autre ne change pour vous.",
  frise: ["Reçue", "Offre en cours", "Demande prise"] as const,
  friseNom: "Où en est cette demande",

  reservee: (date: string) => `Demande prise, réservée jusqu'au ${date}`,
  reserveeLigne: "Un rendez-vous ou une commande la garde 6 mois.",
  termineeTitre: "Offre terminée",
  termineeLigne: "Axion-IA.com s'est occupé de cette demande.",

  heurePasseeRefus:
    "L'offre est terminée : Axion-IA.com s'occupe de cette demande. Une question ? Répondez à l'e-mail reçu.",
  refus: "Cette action n'est pas disponible.",
  nonDisponible: "Cette fonction n'est pas disponible.",

  aFaireTitre: "Offres en cours",
  aFaireLigne: (entreprise: string, quand: string) => `${entreprise} · ${quand}`,

  rappelCase: "Recevoir un rappel une heure avant la fin d'une offre",
  rappelEnregistrer: "Enregistrer",
  rappelNom: "Rappel avant la fin d'une offre",
} as const;
