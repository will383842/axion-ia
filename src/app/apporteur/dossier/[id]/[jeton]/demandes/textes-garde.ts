// Textes de la carte « demande gardée » (lot L6). Peu de mots, aucune formule de pression : jamais « il vous reste »,
// « vous devez », « dernière chance ». « Axion-IA.com » écrit en entier. Lus par le propriétaire avant toute mise en ligne.

export const TEXTES_GARDE = {
  gardeeJusqua: "Gardée pour vous jusqu'à",
  dans: (duree: string) => `dans ${duree}`,
  appeler: "Appeler",
  deuxChoix: "Deux choix, un seul à faire :",
  jeLAiEu: "Je l'ai eu",
  messageLaisse: "Pas de réponse, j'ai laissé un message",
  etSiJeNeClique: "Et si je ne clique pas ?",
  sinonLimite: (heure: string, date: string) =>
    `À ${heure}, Axion-IA.com appelle l'entreprise. Pas de commission sur elle, et elle n'est pas déclarable avant le ${date}.`,
  frise: ["Reçue", "Vous appelez", "Réservée 60 jours", "Rendez-vous = 6 mois"] as const,
  friseNom: "Où en est cette demande",

  reservee: (date: string) => `Réservée jusqu'au ${date}`,
  reserveeLigne: "Un rendez-vous ou une commande la garde 6 mois.",
  messageEtat: "Message laissé",
  messageLigne: "Rappelez au créneau choisi par l'entreprise.",
  messageDejaJoint: "Je l'ai eu",
  messageToujours: "Toujours pas joint",
  nousEssayons: "Nous essayons aussi",
  nousEssayonsLigne: "L'entreprise reste réservée pour vous.",
  verifier: "Réservée, en cours de vérification",
  verifierLigne: "Axion-IA.com regarde cette demande. Rien à faire de votre côté.",
  annulee: "Réservation annulée",
  annuleeLigne: "Cette demande n'est plus réservée. Une erreur ? Répondez à l'e-mail reçu.",
  repriseTitre: "Reprise par Axion-IA.com",
  repriseLigne: "Pas de clic avant l'heure : nous appelons. Pas de commission sur elle.",
  repriseDeclarable: (date: string) => `Déclarable à partir du ${date}.`,
  repriseErreur: "Une erreur de notre côté ? Répondez à l'e-mail reçu.",
  absence: "Reçue pendant votre absence",
  absenceLigne:
    "Axion-IA.com s'en occupe. Pas de commission sur cette demande. Vous pouvez déclarer l'entreprise plus tard.",

  heurePasseeRefus:
    "L'heure est passée : Axion-IA.com a repris la demande. Une erreur de notre côté ? Répondez à l'e-mail reçu.",
  refus: "Cette action n'est pas disponible.",
  nonDisponible: "Cette fonction n'est pas disponible.",

  aFaireTitre: "À faire maintenant",
  aFaireLigne: (entreprise: string, quand: string) => `${entreprise} · ${quand}`,

  absencesTitre: "Mes absences",
  absencesLien: "Mes absences",
  absencesQuestion: "Vous êtes absent ?",
  absencesDu: "Du",
  absencesAu: "Au",
  absencesEnregistrer: "Enregistrer mon absence",
  absencesRegle:
    "Pendant ces dates, les demandes vont à Axion-IA.com. Pas de commission sur elles.",
  absencesAVenir: "À venir",
  absencesAucune: "Aucune absence prévue.",
  absencesAnnuler: "Annuler",
  absencesJours: (n: number) => (n === 1 ? "1 jour" : `${n} jours`),
  absencesPeriode: (debut: string, fin: string) => (debut === fin ? debut : `${debut} au ${fin}`),
  absencesEnregistree: "Absence enregistrée.",
  absencesInvalide: "Dates non valides : la fin doit être le même jour ou après le début.",
  absencesEchec: "Votre absence n'a pas pu être enregistrée. Réessayez dans un instant.",
  absencesRetour: "← Retour aux demandes",
} as const;
