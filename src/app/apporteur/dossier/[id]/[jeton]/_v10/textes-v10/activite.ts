/**
 * Textes visibles de « Mon activité » (E-03) du nouveau design de l'espace. Aucun pourcentage, aucun
 * décompte, aucune mise en regard d'autres apporteurs : seulement les chiffres de la personne.
 */
export const TEXTES_ACTIVITE = {
  titre: "Mon activité",
  sousTitre: "Ce que vous avez construit, mois après mois.",
  etiquettePeriode: "Période de l'activité",
  periodes: { "3": "3 mois", "6": "6 mois", "12": "12 mois", tout: "Depuis le début" },
  afficherAvant: "Afficher les mois d'avant",
  masquerAvant: "Masquer les mois d'avant",
  chiffresCles: "Chiffres clés",
  declarees: "Entreprises déclarées",
  rendezVous: "Entreprises validées",
  ventes: "Entreprises ayant acheté",
  commissions: "Commissions versées",
  // Une définition sous chaque chiffre : elle dit ce que le calcul de `stats-espace` compte vraiment.
  definitions: {
    declarees: "Toutes celles que vous avez déclarées sur la période, quelle que soit la suite.",
    rendezVous:
      "Celles déclarées sur la période dont la déclaration a été validée, le plus souvent grâce à un rendez-vous.",
    ventes:
      "Celles déclarées sur la période dont un achat réglé a ouvert une commission. Un achat remboursé plus tard peut rester compté.",
    commissions:
      "Ce qui vous a été versé sur la période (commissions, parrainages, primes), hors taxes, déductions faites.",
  },
  commissionsParMois: "Commissions versées par mois",
  declareesParMois: "Entreprises déclarées par mois",
  colonneVerse: "Montant versé",
  colonneDeclarees: "Entreprises déclarées",
  parType: "Par type de prestation",
  parTypeCentre: "HT versés",
  parTypeAvantDeductions: "Montants avant déductions.",
  cheminTitre: "Le chemin de vos entreprises",
  etapes: {
    declarees: "Déclarées",
    validees: "Protégées",
    reglees: "Ayant acheté",
    versees: "Versées",
  },
  construitTitre: "Ce que vous avez construit",
  jalonsTitre: "Mes jalons",
  jalonsPhrase: "Des faits datés. Ils s'ajoutent au fil de votre activité.",
  jalonRejoint: "Vous avez rejoint Axion-IA.com",
  voirCommissions: "Voir mes commissions",
  aucun: "Aucun",
  videTitre: "Vos premiers chiffres apparaîtront ici",
  videPhrase: "Au fil de vos déclarations, des graphiques apparaissent.",
  declarer: "Déclarer une entreprise",
  tronque:
    "Les 1 000 dernières lignes sont montrées. Les chiffres plus anciens ne sont pas inclus dans ces graphiques.",
  seulementVous: "Seulement vos propres chiffres. Montants hors taxes, versés sur votre compte.",
  rienSur: (n: number) => `Rien sur ces ${n} mois. Choisissez une période plus longue.`,
  parRapport: (n: number) => `par rapport aux ${n} mois d'avant`,
  autantQue: (n: number) => `Autant que sur les ${n} mois d'avant`,
  depuisArrivee: (mois: string | null) =>
    mois ? `depuis votre arrivée en ${mois}` : "depuis le début",
  surMois: (n: number) => `sur ${n} mois`,
  cheminPhrase: (periode: string) =>
    periode === "tout"
      ? "Depuis le début : de la déclaration au versement."
      : `Des ${periode} derniers mois : de la déclaration au versement.`,
  declareesTexte: (n: number) => (n === 0 ? "Aucune" : `${n} déclarée${n > 1 ? "s" : ""}`),
  versementsTexte: (n: number) => `${n} versement${n > 1 ? "s" : ""}`,
} as const;
