/** Textes propres à l'écran « Challenge » du nouvel espace. Aucun montant ni date écrits ici. */
export const TEXTES_VUE_CHALLENGE_V10 = {
  facturees: "Facturées",
  payees: "Payées en entier",
  enTout: "en tout",
  uneFois: "une seule fois",
  auPlusTard: "au plus tard",
  jours: "jours",
  du: (debut: string) => `du ${debut} au`,
  versement: "Prime à verser",
  versee: "Prime versée",
  verseeLe: "versée le",
  detail: "Niveaux, relevé et conditions",
  marche: "Comment ça marche",
  reglement: "Règlement",
  affiche: "Affiche",
  reglementAAccepter: "Règlement à accepter",
  accordAvantVersement: "La participation reste libre. L'accord est demandé avant tout versement.",
} as const;
