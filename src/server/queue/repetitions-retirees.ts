/**
 * C9b (L2) — répétitions BullMQ des tâches retirées.
 *
 * Retirer un worker ne retire PAS sa répétition dans Redis : sans nettoyage,
 * les créneaux continuent d'empiler des jobs dans une file sans consommateur.
 * Cette liste est gardée à vie (coût nul). `drain()` seulement : jamais
 * `obliterate`, on ne vide pas une file à l'aveugle.
 *
 * Deux conteneurs (D8b) : un ancien worker peut ré-ajouter ces répétitions
 * jusqu'à sa mort ; le nouveau les retire à son démarrage suivant. Inoffensif.
 */
export interface RepetitionRetiree {
  readonly file: string;
  /** `null` : la file n'a jamais eu de répétition posée par le dépôt. */
  readonly jobId: string | null;
  readonly pattern: string | null;
  readonly motif: string;
}

export const REPETITIONS_RETIREES: readonly RepetitionRetiree[] = [
  {
    file: "content-keyword-sync",
    jobId: "content-keyword-sync-cron",
    pattern: "0 4 * * 1",
    motif: "Doublon du recalcul par le robot (copie de GscPageRequeteJour).",
  },
  {
    file: "keyword-opportunity-detector",
    jobId: "keyword-opportunity-detector-cron",
    pattern: "0 6 * * 1",
    motif: "Doublon des détecteurs d'opportunités ; lisait la copie gelée KeywordTracking.",
  },
  {
    file: "site-route-gsc",
    jobId: "site-route-gsc-cron",
    pattern: "0 4 * * *",
    motif: "Les champs Google de SiteRoute sont écrits par un seul auteur : le recalcul.",
  },
  {
    file: "gsc-hcu-monitor",
    jobId: null,
    pattern: null,
    motif: "Squelette jamais allumé ; doublon des tendances d'indexation.",
  },
];

interface FileNettoyable {
  removeRepeatable(name: string, repeat: { pattern: string }, jobId: string): Promise<unknown>;
  drain(delayed?: boolean): Promise<unknown>;
  close(): Promise<unknown>;
}

/**
 * `creerFile` ouvre une file par son nom (dans `queues.ts` : `new Queue(nom, { connection })`).
 * Une file en erreur n'arrête pas les autres ; rien n'est jamais levé.
 */
export async function nettoyerRepetitionsRetirees(
  creerFile: (nom: string) => FileNettoyable,
): Promise<void> {
  for (const e of REPETITIONS_RETIREES) {
    let file: FileNettoyable | null = null;
    try {
      file = creerFile(e.file);
      if (e.jobId && e.pattern) {
        await file.removeRepeatable("tick", { pattern: e.pattern }, e.jobId);
      }
      await file.drain(true);
    } catch (err) {
      console.warn(
        `[bullmq] nettoyage de la file retirée « ${e.file} » impossible : ${
          err instanceof Error ? err.name : "erreur"
        }`,
      );
    } finally {
      try {
        await file?.close();
      } catch {
        /* sans effet */
      }
    }
  }
}
