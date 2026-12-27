/**
 * Les mots du pilotage, définis une fois : chaque chiffre de l'écran affiche sa définition d'ici.
 * Changer une définition change la version.
 */
export const GLOSSAIRE_VERSION = "1";

export const GLOSSAIRE = {
  candidats: {
    mot: "Candidats",
    definition:
      "Personnes dont le dossier de candidature complet date de la période, toutes portes d'entrée.",
  },
  visiosReservees: {
    mot: "Visios réservées",
    definition:
      "Échanges avec un candidat prévus sur la période, quel que soit ce qu'ils sont devenus.",
  },
  visiosTenues: { mot: "Visios tenues", definition: "Parmi elles, notées « a eu lieu »." },
  visiosAnnulees: { mot: "Visios annulées", definition: "Parmi elles, annulées." },
  visiosAbsentes: {
    mot: "Absences",
    definition: "Parmi elles, la personne n'est pas venue.",
  },
  contratsEnvoyes: {
    mot: "Contrats envoyés",
    definition: "Personnes dont le dernier envoi du contrat date de la période.",
  },
  contratsSignes: {
    mot: "Contrats signés",
    definition: "Contrats signés par l'apporteur sur la période.",
  },
  contratsContresignes: {
    mot: "Contrats contresignés",
    definition: "Contrats signés par Axion-IA.com sur la période.",
  },
  actifs: {
    mot: "Apporteurs actifs",
    definition:
      "Au moins 1 € de vente sur la période : une facture payée par une entreprise attribuée, avoirs déduits. Une facture compte quand sa commande a ouvert une commission ; ni le parrainage ni les primes ne sont des ventes.",
  },
  ventes: {
    mot: "Ventes",
    definition: "Total hors taxes, avoirs déduits, des factures payées sur la période.",
  },
  premiersCa: {
    mot: "Premier chiffre d'affaires",
    definition: "Apporteurs dont la toute première vente date de la période.",
  },
  delai: {
    mot: "Délai jusqu'à la première vente",
    definition:
      "Jours entre le contrat signé par Axion-IA.com et la première vente, pour ceux dont elle date de la période (médiane).",
  },
  venteMoyenne: {
    mot: "Ventes moyennes",
    definition: "Ventes de la période divisées par le nombre d'apporteurs actifs.",
  },
  verseMois: {
    mot: "Versé par mois",
    definition: "Virements de chaque mois, hors taxes, déductions faites.",
  },
  versePeriode: {
    mot: "Versé sur la période",
    definition: "Virements de la période, hors taxes, déductions faites.",
  },
  cohorte: {
    mot: "Groupes de départ",
    definition:
      "Apporteurs dont le contrat a été signé par Axion-IA.com le même mois. Pour chaque groupe : la part d'actifs (au moins 1 € de vente) pendant le 1er, le 3e, le 6e et le 12e mois civil suivant. Sous 10 personnes, le taux est masqué. Un mois pas encore terminé n'est pas mesuré.",
  },
  incoherences: {
    mot: "Incohérences",
    definition:
      "Lignes qui ne devraient pas exister dans le réseau, à ce jour, quelle que soit la période choisie. Elles sont signalées, jamais corrigées d'ici.",
  },
  verseMoyen: {
    mot: "Versé moyen",
    definition:
      "Versé sur la période divisé par le nombre d'apporteurs qui ont reçu un versement ou une déduction.",
  },
} as const;
