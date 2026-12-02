// Relance bornée d'une transaction Serializable : Postgres abandonne l'une des deux transactions en
// conflit de lecture/écriture (code Prisma P2034). Le rejeu est sûr, la transaction perdante ayant
// été annulée en entier.

/** Nombre total d'essais d'une transaction Serializable avant d'abandonner. */
export const ESSAIS_SERIALISATION = 4;

/** Options des transactions qui doivent détecter un conflit lecture/écriture sur un SIREN. */
export const OPTIONS_SERIALIZABLE = { isolationLevel: "Serializable" } as const;

export const MESSAGE_CONFLIT_SERIALISATION =
  "Une autre opération est en cours sur ce SIREN : réessayez dans un instant.";

export class ConflitSerialisationError extends Error {
  readonly code = "P2034";
  constructor() {
    super(MESSAGE_CONFLIT_SERIALISATION);
    this.name = "ConflitSerialisationError";
  }
}

export function estConflitSerialisation(err: unknown): boolean {
  return (err as { code?: unknown } | null)?.code === "P2034";
}

/**
 * Exécute `executer` ; sur P2034, la rejoue jusqu'à `essais` fois au total, puis lève
 * `ConflitSerialisationError`. Toute autre erreur remonte telle quelle.
 */
export async function avecRelanceSerialisation<T>(
  executer: () => Promise<T>,
  essais: number = ESSAIS_SERIALISATION,
): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await executer();
    } catch (err) {
      if (!estConflitSerialisation(err)) throw err;
      if (i >= essais) throw new ConflitSerialisationError();
    }
  }
}
