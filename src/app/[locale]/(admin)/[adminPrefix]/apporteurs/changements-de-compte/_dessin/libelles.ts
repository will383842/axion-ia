/** Mots et tons d'un état de demande, communs à la liste et au détail du nouveau dessin. */
export const LIBELLE: Record<string, string> = {
  a_confirmer: "À confirmer par l'apporteur",
  confirmee: "Confirmée",
  validee: "Validée",
  refusee: "Refusée",
  opposee: "Contestée par l'apporteur",
  annulee: "Annulée",
  expiree: "Expirée",
};

export const TON: Record<string, "neutral" | "success" | "destructive" | "warning"> = {
  a_confirmer: "warning",
  confirmee: "warning",
  validee: "success",
  refusee: "destructive",
  opposee: "destructive",
  annulee: "neutral",
  expiree: "neutral",
};
