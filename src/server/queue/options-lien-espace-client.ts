/**
 * Options de tâche des e-mails d'accès à l'espace client (ADR 0086, lot L3). La charge porte un lien
 * qui ouvre l'espace : elle ne doit pas rester dans Redis comme celle des autres e-mails (7 jours
 * après succès, 30 jours après échec, `queues.ts`).
 *
 * PAS ENCORE APPELÉES : l'émetteur arrive au lot L4, qui devra les faire passer par `enqueueEmail`
 * (il n'accepte pas ces deux options aujourd'hui).
 *
 * ⚠️ BullMQ n'applique `age` qu'au passage de la tâche en échec SUIVANTE : une tâche en échec peut donc
 * rester un peu plus d'une heure. Le motif de l'échec reste au journal des e-mails, sans la charge.
 */
import type { JobsOptions } from "bullmq";

export const RETENTION_ECHEC_LIEN_ESPACE_CLIENT_S = 3600;

export const OPTIONS_TACHE_LIEN_ESPACE_CLIENT = {
  removeOnComplete: true,
  removeOnFail: { age: RETENTION_ECHEC_LIEN_ESPACE_CLIENT_S, count: 20 },
} as const satisfies Pick<JobsOptions, "removeOnComplete" | "removeOnFail">;
