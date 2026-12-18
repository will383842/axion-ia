/**
 * Textes de « Mon avenant » V10 : l'offre de priorité sur les demandes gardées (décision de Will du
 * 17/12/2026). Tous les textes visibles de l'écran vivent ici. Relus par le propriétaire avant toute mise en ligne.
 */
export const TEXTES_AVENANT_V10 = {
  titre: "Mon avenant",
  intro:
    "Une offre facultative : être prioritaire sur les demandes reçues par votre page. Vous pouvez la lire sans rien signer.",
  offre: {
    titre: "L'offre de priorité",
    phrase:
      "Les demandes reçues par votre page vous sont gardées, et vous avez un délai simple pour y répondre.",
  },
  regle: {
    titre: "Le délai de réponse",
    lignes: [
      "Demande reçue entre 9 h et 16 h un jour ouvré : répondez avant 18 h le jour même.",
      "Demande reçue à tout autre moment : répondez avant 11 h le jour ouvré suivant.",
      "Un rappel vous est envoyé 1 h avant l'heure limite.",
    ],
  },
  sansReponse: {
    titre: "Si vous ne répondez pas",
    phrase:
      "Axion-IA.com reprend la demande ; vous ne touchez pas de commission sur cette demande. Il n'y a rien d'autre à faire.",
  },
  facultatif:
    "Cet avenant est facultatif. Votre contrat et votre page restent tels qu'ils sont si vous ne le signez pas.",
  signature: {
    action: "Signer l'avenant",
    fermee: "La signature n'est pas encore ouverte. Nous vous écrivons dès qu'elle l'est.",
  },
  retour: "Retour à ma page",
} as const;
