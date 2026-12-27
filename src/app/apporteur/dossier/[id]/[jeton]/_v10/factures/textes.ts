/** Cartes « Factures et relevés » (lot 3-A). Les montants arrivent déjà formatés. */
export const TEXTES_MONTANTS_PIECES = {
  avoirsDeduits: (montant: string) => `Avoirs déduits : ${montant} hors taxes`,
  netApresAvoirs: (montant: string) => `Net après avoirs : ${montant} hors taxes`,
} as const;
