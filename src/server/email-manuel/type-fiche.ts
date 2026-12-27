/** Règles sur le type d'une fiche. Aucune dépendance : lu au site comme au départ (worker). */

/** Une fiche client se lit par ses contacts ; les autres fiches portent une seule personne. */
export const estFicheClient = (entiteType: string): boolean =>
  entiteType === "Client" || entiteType === "ClientContact";
