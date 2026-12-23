/**
 * Délai d'un examen d'appel : 15 jours à partir du jour d'ouverture, comptés en jours de Paris.
 * Module PUR (aucun import) : le composant client le charge sans tirer la base.
 */
export const JOURS_EXAMEN = 15;
export const MOTIF_EXAMEN_MIN = 15;
/** Deux motifs, leurs deux étiquettes et leur séparateur tiennent dans les 500 caractères du texte chiffré. */
export const MOTIF_EXAMEN_MAX = 220;
/** Question à l'apporteur sur un appel noté (A10a) : bornes de l'écran, de l'action et de l'émetteur. */
export const QUESTION_MIN = 10;
export const QUESTION_MAX = 500;

const jourParis = (d: Date): string =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);

const enFrancais = (jour: string): string =>
  new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", day: "numeric", month: "long" }).format(
    new Date(`${jour}T12:00:00Z`),
  );

/** Jour limite (AAAA-MM-JJ, Paris) : le jour d'ouverture + 15 jours. La décision se prend AVANT ce jour. */
export function jourLimiteExamen(ouvertAt: Date): string {
  const d = new Date(`${jourParis(ouvertAt)}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + JOURS_EXAMEN);
  return d.toISOString().slice(0, 10);
}

/** Vrai dès que le jour limite est atteint (jour de Paris de `maintenant` ≥ jour limite). */
export const delaiDepasse = (ouvertAt: Date, maintenant: Date): boolean =>
  jourParis(maintenant) >= jourLimiteExamen(ouvertAt);

export const TEXTE_DELAI_DEPASSE = "Date dépassée : décidez maintenant.";

/** « Examen ouvert le 5 janvier, décision avant le 20 janvier. » */
export const texteDelaiExamen = (ouvertAt: Date): string =>
  `Examen ouvert le ${enFrancais(jourParis(ouvertAt))}, décision avant le ${enFrancais(jourLimiteExamen(ouvertAt))}.`;
