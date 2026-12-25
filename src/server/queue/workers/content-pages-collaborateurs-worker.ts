/**
 * Worker BullMQ de la file `equipe-textes` (pages des collaborateurs) : amélioration des textes.
 * TOUJOURS démarré, ÉTEINT par défaut : sans l'interrupteur `equipe.redaction_auto`, la tâche ne lit
 * rien et n'appelle rien. `concurrency: 1`, `attempts: 1` (côté file) : aucune boucle de relance.
 * Aucun nom, aucun texte dans les journaux : des identifiants techniques.
 *
 * Marqueur de déploiement (`grep` dans le conteneur du worker) : `content-pages-collaborateurs-worker`.
 */
import { Worker, type Job } from "bullmq";

import { captureWorkerError } from "@/server/queue/lib/sentry-worker";
import {
  EQUIPE_TEXTES_QUEUE_NAME,
  type EquipeTextesFicheDepartement,
  type EquipeTextesJobData,
} from "@/server/queue/types";

export { EQUIPE_TEXTES_QUEUE_NAME };

function estFicheDepartement(d: EquipeTextesJobData): d is EquipeTextesFicheDepartement {
  return d.tache === "fiche_departement";
}

export async function processJob(job: Job<EquipeTextesJobData>): Promise<void> {
  if (estFicheDepartement(job.data)) {
    // Fiche locale par département : le code seul dans la charge. Éteint par défaut (`equipe.fiches_departement`).
    const { traiterFicheDepartement } = await import("@/server/equipe/fiche-departement/traiter");
    const issue = await traiterFicheDepartement(job.data.codeDepartement);
    console.warn(
      `[pages-collaborateurs-worker] fiche département ${job.data.codeDepartement} : ${issue}`,
    );
    return;
  }
  if (job.data.tache === "ameliorer") {
    // Import PARESSEUX : Prisma et le client du modèle ne se chargent qu'au premier passage.
    const { executerAmelioration } =
      await import("@/server/content-gen/pages-collaborateurs/ameliorer");
    const issue = await executerAmelioration(job.data.ameliorationId);
    console.warn(
      `[pages-collaborateurs-worker] amélioration ${job.data.ameliorationId} : ${issue}`,
    );
    return;
  }
  if (job.data.tache === "similarite") {
    const { executerSimilarite } =
      await import("@/server/content-gen/pages-collaborateurs/similarite");
    const issue = await executerSimilarite(job.data.ameliorationId);
    console.warn(`[pages-collaborateurs-worker] similarité ${job.data.ameliorationId} : ${issue}`);
    return;
  }
  if (job.data.tache === "examiner" || job.data.tache === "reprendre") {
    // Une reprise fait partie de l'examen qui la décide : `reprendre` lancée seule traite l'examen
    // en attente (idempotent : une ligne déjà prise est ignorée). Le worker connaît les deux noms
    // AVANT que l'application ne les émette.
    const { executerExamen } =
      await import("@/server/content-gen/pages-collaborateurs/examen/examiner");
    const id = job.data.examenId ?? job.data.ameliorationId;
    const issue = await executerExamen(id);
    console.warn(`[pages-collaborateurs-worker] examen ${id} : ${issue}`);
    return;
  }
  if (job.data.tache === "chef" || job.data.tache === "analyse_locale") {
    // Lot 4 « Ma page web » : le worker connaît ces tâches AVANT que l'application ne les émette
    // (AGENTS.md, contrat app ↔ worker). Interrupteur éteint = la ligne en_attente passe à eteinte, aucune autre écriture, aucun appel au modèle.
    const { executerTacheAgent } =
      await import("@/server/content-gen/pages-collaborateurs/taches-agents");
    const issue = await executerTacheAgent(job.data.tache, job.data.ameliorationId);
    console.warn(`[pages-collaborateurs-worker] ${job.data.tache} : ${issue}`);
    return;
  }
  console.warn("[pages-collaborateurs-worker] tâche inconnue ignorée");
}

let workerInstance: Worker<EquipeTextesJobData> | null = null;
let minuteurReprise: NodeJS.Timeout | null = null;

/** Lot 6 : toutes les 10 min, relance une tâche `chef` perdue (éteint par défaut : l'interrupteur est relu à chaque passage). */
const INTERVALLE_REPRISE_MS = 10 * 60_000;

export function startPagesCollaborateursWorker(): Worker<EquipeTextesJobData> {
  if (workerInstance) return workerInstance;
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) {
    throw new Error("REDIS_URL not set — content-pages-collaborateurs-worker cannot start");
  }
  workerInstance = new Worker<EquipeTextesJobData>(EQUIPE_TEXTES_QUEUE_NAME, processJob, {
    connection: { url: redisUrl },
    concurrency: 1,
    lockDuration: 120_000,
    removeOnComplete: { count: 200 },
    removeOnFail: { count: 200 },
  });
  minuteurReprise ??= setInterval(() => {
    void import("@/server/equipe/chef/reprise-perdue")
      .then(async ({ reprendreChefsPerimes }) => {
        const { alerterPageEquipeBloquee } =
          await import("@/features/apporteurs-reseau/alerte-telegram");
        const { lireIdentiteAlerte } = await import("@/server/equipe/chef/identite-alerte");
        await reprendreChefsPerimes({
          alerter: async (memberId, cause) => {
            const { prenom, nom } = await lireIdentiteAlerte(memberId);
            return alerterPageEquipeBloquee({ memberId, prenom, nom, cause });
          },
        });
      })
      .catch(() =>
        console.warn("[pages-collaborateurs-worker] reprise des tâches perdues : erreur"),
      );
  }, INTERVALLE_REPRISE_MS);
  minuteurReprise.unref();
  // Arrêt du worker (SIGTERM) : la reprise des tâches perdues s'arrête avec lui.
  workerInstance.on("closing", () => {
    if (minuteurReprise) clearInterval(minuteurReprise);
    minuteurReprise = null;
    workerInstance = null;
  });
  workerInstance.on("failed", (job, err) => {
    console.error(`[pages-collaborateurs-worker] job ${job?.id} failed`);
    captureWorkerError("pages-collaborateurs", EQUIPE_TEXTES_QUEUE_NAME, job, err);
  });
  return workerInstance;
}
