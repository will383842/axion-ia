/**
 * Textes visibles de « Mon activité » (E-03) du nouveau design de l'espace. Aucun pourcentage, aucun
 * décompte, aucune mise en regard d'autres apporteurs : seulement les chiffres de la personne.
 */
export const TEXTES_ACTIVITE = {
  titre: "Mon activité",
  dejaVerse: "Déjà versé",
  verseSur: (n: number) => `Versé sur ${n} mois`,
  etiquettePeriode: "Période de l'activité",
  periodes: { "3": "3 mois", "6": "6 mois", "12": "12 mois", tout: "Tout" },
  entreprises: "Entreprises",
  // Une définition par chiffre : elle dit ce que le calcul de `stats-espace` compte vraiment.
  aide: "Que comptent ces chiffres ?",
  definitions: {
    declarees: "Toutes celles que vous avez déclarées sur la période, quelle que soit la suite.",
    protegees:
      "Celles déclarées sur la période dont la déclaration a été validée, le plus souvent grâce à un rendez-vous.",
    ventes:
      "Celles déclarées sur la période dont un achat réglé a ouvert une commission. Un achat remboursé plus tard peut rester compté.",
    versees: "Celles déclarées sur la période dont une commission vous a été versée.",
    commissions:
      "Ce qui vous a été versé sur la période (commissions, parrainages, primes), hors taxes, déductions faites.",
  },
  parMois: "Par mois",
  parType: "Par type de prestation",
  parTypeAvantDeductions: "Montants avant déductions.",
  etapes: {
    declarees: "Déclarées",
    protegees: "Protégées",
    reglees: "Ont acheté",
    versees: "Versées",
  },
  jalonsTitre: "Mes jalons",
  jalonsPhrase: "Des faits datés. Ils s'ajoutent au fil de votre activité.",
  jalonRejoint: "Vous avez rejoint Axion-IA.com",
  voirCommissions: "Voir mes commissions",
  aucun: "Aucun",
  videTitre: "Vos chiffres apparaîtront ici",
  declarer: "Déclarer une entreprise",
  toutVoir: "Tout voir",
  tronqueTitre: "Les 1 000 dernières lignes seulement",
  tronque: "Les chiffres plus anciens ne sont pas comptés ici.",
  seulementVous: "Seulement vos propres chiffres. Montants hors taxes, versés sur votre compte.",
  rienSur: (n: number) => `Rien sur ${n} mois`,
  versementsTexte: (n: number) => `${n} versement${n > 1 ? "s" : ""}`,
} as const;
