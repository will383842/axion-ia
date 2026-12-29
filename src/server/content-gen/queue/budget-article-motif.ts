/**
 * Motif « en attente de budget » et filtre des files de relecture. AUCUN import : le plan annuel le
 * lit sans tirer la file (BullMQ) derrière lui.
 */
export const PREFIXE_ATTENTE_BUDGET = "Budget de l'article atteint";
export const DETAIL_SANS_TEXTE = "Aucune nouvelle dépense sans votre accord.";

/** Filtre Prisma : un article en attente de budget SANS texte n'est pas « à relire ». */
export const HORS_ATTENTE_SANS_TEXTE = {
  OR: [
    // `NOT startsWith` seul écarterait aussi les motifs absents (NULL en SQL).
    { errorMessage: null },
    { NOT: { errorMessage: { startsWith: `${PREFIXE_ATTENTE_BUDGET}. ${DETAIL_SANS_TEXTE}` } } },
  ],
};
