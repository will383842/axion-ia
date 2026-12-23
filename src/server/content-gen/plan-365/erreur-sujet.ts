/**
 * Plan 365 : échec d'UN sujet, survenu avant toute écriture (aucune ligne créée ni modifiée, rien
 * en file). Le tick passe alors au sujet suivant. Toute autre erreur d'enfilage ou de reprise arrête
 * le tick, comme avant.
 */
export class ErreurSujetIsole extends Error {
  constructor(idSujet: string, cause: unknown) {
    super(`sujet ${idSujet} : ${cause instanceof Error ? cause.message : String(cause)}`, {
      cause,
    });
    this.name = "ErreurSujetIsole";
  }
}

/** Marqueur d'alerte d'un jour de Paris : une seule remontée à la surveillance par jour. */
export const cleAlerteSujetEnErreur = (jour: string): string => `plan365:alerte-sujet:${jour}`;

/**
 * Sujets passés parce qu'ils ont échoué seuls : remontés à la surveillance au plus une fois par jour.
 * Ne lève jamais : une alerte perdue ne fait pas échouer le tick.
 */
export async function alerterSujetsEnErreur(
  ids: ReadonlyArray<string> | undefined,
  jour: string,
  deps: {
    /** `true` si le marqueur vient d'être posé. */
    readonly poserMarqueur: (cle: string, ttlSec: number) => Promise<boolean>;
    readonly capturer: (erreur: Error) => void;
  },
): Promise<void> {
  if (!ids || ids.length === 0) return;
  try {
    if (!(await deps.poserMarqueur(cleAlerteSujetEnErreur(jour), 2 * 86_400))) return;
    deps.capturer(new Error(`plan 365 : sujet(s) en erreur, passé(s) : ${ids.join(", ")}`));
  } catch (e) {
    console.warn(
      "[plan365] alerte sujet en erreur non envoyée :",
      e instanceof Error ? e.message : e,
    );
  }
}
