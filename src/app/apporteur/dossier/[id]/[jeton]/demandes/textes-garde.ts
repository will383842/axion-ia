// Textes de la carte « offre de priorité » (décision du 17/12/2026). Peu de mots, aucune formule de pression ni de
// sanction : « offre », « vous pouvez ». « Axion-IA.com » écrit en entier. Lus par le propriétaire avant mise en ligne.

export const TEXTES_GARDE = {
  offreJusqua: (limite: string) => `Offre ouverte jusqu'à ${limite}`,
  appeler: "Appeler",
  jePrends: "Je prends cette demande",
  siJeNePrendsPas: "Si vous ne la prenez pas, Axion-IA.com s'en occupe. Ce n'est pas une pénalité.",
  frise: ["Reçue", "Offre en cours", "Demande prise"] as const,
  friseNom: "Où en est cette demande",

  reservee: (date: string) => `Demande prise, réservée jusqu'au ${date}`,
  reserveeLigne: "Un rendez-vous ou une commande la garde 6 mois.",
  siretATrouverTitre: "Demande prise, SIRET à trouver",
  siretATrouverLigne:
    "Nous cherchons le numéro SIRET de l'entreprise et vous écrivons dès qu'il est trouvé. La réservation compte alors depuis votre acceptation.",
  dejaReserveeTitre: "Demande prise, déjà réservée pour vous",
  dejaReserveeLigne: "Cette entreprise vous est déjà réservée : rien de plus à faire.",
  doublonTitre: "Demande en double",
  doublonLigne: (date: string | null) =>
    date
      ? `Même entreprise que votre demande du ${date} : rien de plus à faire.`
      : "Même entreprise qu'une autre de vos demandes : rien de plus à faire.",
  termineeTitre: "Offre terminée",
  termineeLigne:
    "Axion-IA.com s'est occupé de cette demande. Ce n'est pas une pénalité, et vos autres entreprises ne sont pas touchées. Comme pour toute demande traitée par Axion-IA.com, l'entreprise n'est pas déclarable pendant cette prise en charge (article 3.5 de votre contrat).",
  priseLigne:
    "Axion-IA.com traite aussi cette demande : vous n'avez pas à répondre à l'entreprise.",
  rappelOui: "Cette entreprise a accepté d'être rappelée.",
  rappelNon: "Cette entreprise n'a pas demandé à être rappelée par téléphone.",

  heurePasseeRefus:
    "L'offre est terminée : Axion-IA.com s'occupe de cette demande. Une question ? Répondez à l'e-mail reçu.",
  refus: "Cette action n'est pas disponible.",
  // Un refus du serveur = UNE phrase dans la carte. Clé = code porté par l'adresse de retour (jamais un texte libre).
  refusParCode: {
    heure:
      "L'offre est terminée : Axion-IA.com s'occupe de cette demande. Une question ? Répondez à l'e-mail reçu.",
    non_reservable: "Cette demande ne peut pas être prise ici : Axion-IA.com s'en occupe.",
    emprunt:
      "Vous regardez cet espace à la place de l'apporteur : il doit prendre la demande lui-même, depuis son propre lien.",
    indisponible: "Cette réponse n'a pas pu être enregistrée pour le moment. Réessayez plus tard.",
    refus: "Cette réponse n'a pas pu être enregistrée.",
  } as Record<string, string>,
  nonDisponible: "Cette fonction n'est pas disponible.",

  aFaireTitre: "Offres en cours",
  aFaireLigne: (entreprise: string, quand: string) => `${entreprise} · ${quand}`,

  rappelCase: "Recevoir un rappel une heure avant la fin d'une offre",
  rappelEnregistrer: "Enregistrer",
  rappelNom: "Rappel avant la fin d'une offre",
} as const;
