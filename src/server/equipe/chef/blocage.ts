/**
 * « Ma page web » (lot 6) : pourquoi l'équipe d'agents IA n'a pas rendu la page « prête ». Codes seulement : jamais un
 * nom, un e-mail ni un texte de la page. Module neutre (lu par l'application, la console et le worker).
 */
export const CAUSES_CHEF = [
  "personne",
  "photo",
  "gabarit",
  "texte",
  "indexation",
  "cycles",
  "cout",
  "examen",
] as const;
export type CauseChef = (typeof CAUSES_CHEF)[number];

export const PREFIXE_MOTIF_BLOCAGE = "bloquee_";

export const LIBELLES_CAUSE: Record<CauseChef, string> = {
  personne: "la fiche de la personne",
  photo: "la photo",
  gabarit: "le gabarit de la page",
  texte: "les textes",
  indexation: "l'indexation",
  cycles: "plusieurs reprises sans y arriver",
  cout: "le plafond de coût de la page",
  examen: "l'examen n'a pas pu se faire",
};

/** Pur : ramène une cause d'examen (liste ouverte côté worker) à une cause connue. */
export function causeDe(brut: unknown): CauseChef {
  return (CAUSES_CHEF as readonly string[]).includes(brut as string)
    ? (brut as CauseChef)
    : "examen";
}

export const motifBlocage = (c: CauseChef): string => `${PREFIXE_MOTIF_BLOCAGE}${c}`;

/** Pur : la cause lue dans le motif d'une ligne `chef`, ou `null` si ce n'est pas un blocage. */
export function causeDuMotif(motif: string | null | undefined): CauseChef | null {
  if (!motif?.startsWith(PREFIXE_MOTIF_BLOCAGE)) return null;
  const c = motif.slice(PREFIXE_MOTIF_BLOCAGE.length);
  return (CAUSES_CHEF as readonly string[]).includes(c) ? (c as CauseChef) : null;
}

/** Étiquette de la console « À valider ». */
export const etiquetteBlocage = (c: CauseChef): string =>
  `Bloquée par l'équipe IA : ${LIBELLES_CAUSE[c]}`;

/**
 * Pur : coût de la page + estimation de la prochaine étape sous le plafond de la page ? Les plafonds globaux
 * (`verifierPlafonds`) sont vérifiés à part, par l'appelant.
 */
export function coutPageAcceptable(
  coutActuelUsd: number,
  estimationUsd: number,
  max: number,
): boolean {
  return coutActuelUsd + estimationUsd <= max;
}
