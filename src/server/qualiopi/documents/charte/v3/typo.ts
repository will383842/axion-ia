/** Charte v3 — mesures des pièces (A4 portrait), relevées sur la maquette acceptée le 30/12/2026. */

export const mm = (valeur: number): number => (valeur * 72) / 25.4;

export const CHARTE3_MESURES = {
  margeCote: mm(16),
  /** Haut des pages suivantes (sous le bandeau réduit). */
  margeHaut: mm(21),
  /** Réserve du pied paginé. */
  // Pire cas du pied (sans numéro d'activité, adresse sur deux lignes) : 28,3 mm mesurés.
  basReserve: mm(28.5),
  piedBas: mm(6),
  bandeau: mm(47),
  /** Le contenu de la première page commence ici. */
  debutContenu: mm(50),
  bandeauReduit: mm(16),
  rayonCarte: mm(4),
  rayonBloc: mm(5),
  /** Logo : au moins 25 mm de large. */
  logoLargeur: mm(28),
} as const;
