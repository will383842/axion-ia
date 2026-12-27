/**
 * Options de tâche des e-mails d'accès à l'espace client (ADR 0086, lot L3). La charge porte un lien
 * qui ouvre l'espace : elle ne doit pas rester dans Redis comme celle des autres e-mails (7 jours
 * après succès, 30 jours après échec, `queues.ts`).
 *
 * PAS ENCORE APPELÉES : l'émetteur arrive au lot L4, qui devra les faire passer par `enqueueEmail`
 * (il n'accepte pas ces deux options aujourd'hui).
 *
 * ⚠️ `removeOnFail: true`, jamais `{ age, count }` : BullMQ applique un âge ou un nombre à TOUTE la file
 * des échecs, pas à la tâche qui les porte ; il effacerait les autres e-mails en échec. `true` ne retire
 * que la tâche concernée, une fois ses tentatives épuisées.
 *
 * Conséquence : un de ces e-mails en échec ne se renvoie pas depuis la file. Le motif reste au journal
 * des e-mails (`EmailLog`), sans la charge ; la personne redemande un lien.
 */
import type { JobsOptions } from "bullmq";

export const OPTIONS_TACHE_LIEN_ESPACE_CLIENT = {
  removeOnComplete: true,
  removeOnFail: true,
} as const satisfies Pick<JobsOptions, "removeOnComplete" | "removeOnFail">;
