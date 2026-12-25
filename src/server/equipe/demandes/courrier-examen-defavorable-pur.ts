// Bornes des faits communiqués à l'apporteur (module PUR : le composant client le charge sans tirer la base).
export const FAITS_MIN = 20;
export const FAITS_MAX = 600;
/** Trace des faits du courrier, écrite dans la transaction de clôture (colonne `action` : VARCHAR(40)). */
export const ACTION_COURRIER_EXAMEN = "demande.appel_examen_courrier";
