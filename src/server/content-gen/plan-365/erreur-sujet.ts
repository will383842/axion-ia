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
