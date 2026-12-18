/**
 * Textes de « Mon avenant » V10 : l'offre de priorité sur les demandes reçues (décision de Will du
 * 17/12/2026). Tous les textes visibles de l'écran vivent ici. Relus par le propriétaire avant toute mise en ligne.
 */
export const TEXTES_AVENANT_V10 = {
  titre: "Mon avenant",
  intro:
    "Une offre facultative : être prioritaire sur les demandes reçues par votre page. Vous pouvez la lire sans rien signer.",
  offre: {
    titre: "L'offre de priorité",
    phrase:
      "Pour les demandes reçues par votre page, vous avez une offre de priorité : un délai simple pour prendre la demande, sans aucune obligation de rappeler.",
  },
  regle: {
    titre: "Le délai de réponse (heure de Paris)",
    lignes: [
      "Demande reçue un jour ouvré de 9 h à 16 h (16 h exclu) : offre de priorité jusqu'à 18 h le jour même.",
      "Demande reçue à tout autre moment (y compris avant 9 h, le week-end et un jour férié) : offre de priorité jusqu'à 11 h le jour ouvré suivant.",
      "Pour prendre la demande, il suffit de cliquer sur « Je prends cette demande » dans votre espace avant l'heure limite : vous n'avez aucune obligation de rappeler.",
      "Si vous le souhaitez, vous pouvez activer en option un rappel 1 h avant l'heure limite. Il est désactivé par défaut.",
    ],
  },
  sansReponse: {
    titre: "Si vous ne prenez pas la demande",
    phrase:
      "Axion-IA.com reprend la demande ; vous ne touchez pas de commission sur cette demande. Cette demande suit alors la règle de l'article 3.5 du contrat. Il n'y a rien d'autre à faire.",
  },
  facultatif:
    "L'offre de priorité est un engagement unilatéral d'Axion-IA.com : elle ne crée aucune obligation à votre charge. Signer l'avenant, c'est seulement accepter d'en bénéficier aux conditions ci-dessus. Cet avenant est facultatif. Votre contrat et votre page restent tels qu'ils sont si vous ne le signez pas.",
  signature: {
    action: "Signer l'avenant",
    fermee: "La signature n'est pas encore ouverte. Nous vous écrivons dès qu'elle l'est.",
  },
  retour: "Retour à ma page",
} as const;
