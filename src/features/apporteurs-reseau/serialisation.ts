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
  const e = err as { code?: unknown; meta?: { code?: unknown } } | null;
  if (e?.code === "P2034") return true;
  // Requête brute : Prisma enveloppe l'échec Postgres 40001 (serialization_failure) dans P2010.
  // Interblocage 40P01 (deadlock_detected) : Postgres a annulé cette transaction en entier, le rejeu est
  // sûr de la même façon. Jamais P2002 (unicité) : rejouer reproduirait le même refus.
  return e?.code === "P2010" && ["40001", "40P01"].includes(String(e.meta?.code));
}

const attente = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Exécute `executer` ; sur P2034 (ou interblocage 40P01), la rejoue jusqu'à `essais` fois au total, puis lève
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
      // Petite attente aléatoire (20-100 ms) : deux perdants ne se heurtent pas de nouveau en même temps.
      await attente(20 + Math.floor(Math.random() * 81));
    }
  }
}
