/**
 * C44 lot 2 : une preuve de fact-check ABSENTE peut venir de deux causes très différentes.
 *  - le fact-check a rendu un verdict avec réserves : l'article n'est pas vérifié, il reste retenu (FOND (c)) ;
 *  - le fact-check n'a rien rendu (job interrompu, redémarrage, fournisseur indisponible) : c'est une
 *    PANNE. Elle ne doit pas créer une file humaine : le worker de publication REPORTE (moveToDelayed).
 * Fonction pure. Au-delà de `DELAI_MAX_PANNE_MS` depuis la création du job, la panne n'est plus tenue
 * pour passagère : l'article retourne en relecture, comme avant.
 */

export const DELAI_MAX_PANNE_MS = 6 * 60 * 60 * 1000;
/** Délai de report entre deux essais (la fenêtre de goutte-à-goutte reste appliquée en aval). */
export const DELAI_REPORT_PANNE_MS = 15 * 60 * 1000;

export interface LigneJournalFactCheck {
  readonly message: string;
  readonly metadata?: unknown;
}

/** Vrai si le journal du job porte un verdict de fact-check Claude réel (hors erreur technique). */
export function verdictFactCheckRendu(lignes: ReadonlyArray<LigneJournalFactCheck>): boolean {
  return lignes.some((l) => {
    if (!/^(Fact-check par Claude|Vérification finale par Claude)\s*:/i.test(l.message))
      return false;
    const m = l.metadata;
    const erreur =
      typeof m === "object" && m !== null && (m as Record<string, unknown>)["erreur"] === true;
    return !erreur && !/indisponible/i.test(l.message);
  });
}

export function preuveAbsenteParPanne(args: {
  readonly lignes: ReadonlyArray<LigneJournalFactCheck>;
  readonly creeLe: Date;
  readonly maintenant: Date;
}): boolean {
  if (args.maintenant.getTime() - args.creeLe.getTime() > DELAI_MAX_PANNE_MS) return false;
  return !verdictFactCheckRendu(args.lignes);
}
