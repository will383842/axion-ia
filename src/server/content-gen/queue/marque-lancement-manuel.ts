/**
 * Marque « lancement à la main » (`job.data.lancementManuel`, lue par le plafond d'articles du jour).
 * Elle ne vit que dans la tâche : la mise en pause, qui retire la tâche, la note ici dans le Redis
 * de la file pour que la tâche recréée la retrouve. Ne lève jamais : sans elle, l'article attend
 * seulement une place du jour.
 */
import type { Queue } from "bullmq";

const TTL_SECONDES = 30 * 24 * 3600;
const cle = (jobId: string): string => `axion:cg:lancement-manuel:${jobId}`;

interface ClientMemo {
  set(cle: string, valeur: string, mode: "EX", secondes: number): Promise<unknown>;
  get(cle: string): Promise<string | null>;
}

const client = async (queue: Queue): Promise<ClientMemo> =>
  (await queue.client) as unknown as ClientMemo;

function porte(tache: { data?: unknown } | null | undefined): boolean {
  return (tache?.data as { lancementManuel?: unknown } | undefined)?.lancementManuel === true;
}

/** À appeler avant de retirer une tâche que l'on recréera plus tard. */
export async function memoriserLancementManuel(
  queue: Queue,
  jobId: string,
  tache: { data?: unknown },
): Promise<void> {
  if (!porte(tache)) return;
  try {
    await (await client(queue)).set(cle(jobId), "1", "EX", TTL_SECONDES);
  } catch (err) {
    console.warn(
      `[lancement-manuel] marque non notée job=${jobId}:`,
      err instanceof Error ? err.message : err,
    );
  }
}

/** Marque portée par la tâche à remplacer, ou notée quand elle a été retirée. */
export async function estLancementManuel(
  queue: Queue,
  jobId: string,
  tache: { data?: unknown } | null | undefined,
): Promise<boolean> {
  if (porte(tache)) return true;
  try {
    return (await (await client(queue)).get(cle(jobId))) === "1";
  } catch {
    return false;
  }
}
