/**
 * Ce que dit un geste quand la trace (`trace-effacement.ts`) n'a pas pu être préparée : il s'arrête
 * avant d'avoir rien détruit.
 */

/** Effacement demandé, ou page « Équipe » : à refaire. */
export const MESSAGE_TRACE_NON_PREPAREE =
  "Rien n'a été effacé : la trace n'a pas pu être préparée. Réessayez.";

/** Ménage : il peut attendre, on refuse plutôt que de perdre un lien vers une personne opposée. */
export const MESSAGE_MENAGE_REFUSE =
  "Rien n'a été supprimé : impossible de vérifier si cette personne s'est opposée à nos e-mails. Réessayez ; si le refus persiste, signalez-le.";

/** Pour un geste sans réponse de refus : l'action qui l'appelle affiche `message`. */
export class ErreurTraceNonPreparee extends Error {
  constructor(message: string = MESSAGE_TRACE_NON_PREPAREE) {
    super(message);
    this.name = "ErreurTraceNonPreparee";
  }
}

/** Le nom de l'erreur seulement : son texte peut porter une donnée de la personne. */
export function journaliserTraceImpossible(geste: string, err: unknown): void {
  console.error(
    `[trace-effacement] ${geste} : rien d'effacé, trace impossible :`,
    err instanceof Error ? err.name : "erreur",
  );
}
