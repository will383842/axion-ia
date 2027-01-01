/**
 * Synchronisation sortante vers Axion CRM Pro — worker BullMQ (lot L2).
 *
 * DEUX PASSES, DEUX RÔLES
 * -----------------------
 *  · `emit`  — une ligne d'outbox précise, enfilée juste après l'écriture
 *              métier. C'est la FRAÎCHEUR : le CRM voit le lead en quelques
 *              secondes.
 *  · `sweep` — toutes les 10 minutes, reprend les lignes `pending`/`failed`
 *              dont l'heure de nouvelle tentative est venue. C'est la
 *              GARANTIE : si Redis a été purgé, si le worker était à terre, si
 *              le CRM était injoignable, c'est ce passage qui rattrape.
 *
 * 🔴 La leçon IndexNow s'applique ici mot pour mot : un job vert qui ne relaie
 * rien est le pire des états. Le balayage journalise donc ce qu'il a
 * RÉELLEMENT émis, et le retard du plus vieux `pending` — pas un « OK ».
 *
 * INERTE PAR DÉFAUT
 * -----------------
 * Sans `CRM_SYNC_ENABLED=true`, aucune ligne d'outbox n'existe (rien n'en écrit)
 * et l'émission sort immédiatement. Le worker tourne alors à vide, sans un seul
 * appel réseau ni une seule requête inutile.
 */

import { Worker, type Job } from "bullmq";

import { prisma } from "@/lib/prisma";
import { alertCrmSync, CRM_SYNC_BACKLOG_THRESHOLD } from "@/server/crm-sync/alerts";
import { isCrmSyncEnabled } from "@/server/crm-sync/config";
import { balayerDossiersClients } from "@/server/crm-sync/dossier-client";
import { emitOutboxRow } from "@/server/crm-sync/emit";
import { balayerAbstentionsReseau } from "@/server/crm-sync/reseau-abstention";
import { balayerReseauApporteurs } from "@/server/crm-sync/reseau-apporteur";
import { balayerCandidatsReseau } from "@/server/crm-sync/reseau-candidat";
import { balayerDeclarationsReseau } from "@/server/crm-sync/reseau-declaration";
import { balayerHistoriqueReseau } from "@/server/crm-sync/reseau-historique";
import { balayerIndicateursReseau } from "@/server/crm-sync/reseau-indicateurs";
import { balayerDementisReseau } from "@/server/crm-sync/reseau-dementi";
import { runCrmSyncReconciliation } from "@/server/crm-sync/reconcile";
import { captureWorkerError } from "@/server/queue/lib/sentry-worker";

export const CRM_SYNC_QUEUE_NAME = "crm-sync";

/**
 * `reconcile` ajouté au lot L5 : le passage QUOTIDIEN qui compare les
 * enregistrements source aux `subject_ref` émis. Le balayage donne la
 * fraîcheur, la réconciliation donne la garantie.
 *
 * `dossiers` (25/10/2026) : relit les dossiers clients et pose en outbox ceux
 * qui ont changé (synchro automatique console → CRM). Un ANCIEN worker qui
 * recevrait ce type (fenêtre app/worker) le traite comme un balayage de
 * l'outbox : sans `outboxId`, il tombe dans la branche `sweep`. Inoffensif.
 *
 * `reseau` (V2-24) : la photo des apporteurs contresignés, puis les déclarations d'entreprise
 * puis les indicateurs, les démentis et la liste « ne pas démarcher » (tous éteints par défaut,
 * sauf la photo qui a son propre drapeau). Même repli pour un ancien worker.
 */
export type CrmSyncJobType = "emit" | "sweep" | "reconcile" | "dossiers" | "reseau";

export interface CrmSyncJobData {
  readonly type?: CrmSyncJobType;
  /** Renseigné pour un job `emit`. */
  readonly outboxId?: string;
}

/** Plafond par passage : le CRM tourne sur un CPX22, on ne le mitraille pas. */
const SWEEP_BATCH = 50;

export async function sweepCrmSyncOutbox(): Promise<{
  emitted: number;
  sent: number;
  gaveUp: number;
  backlog: number;
  oldestPendingMinutes: number | null;
}> {
  if (!isCrmSyncEnabled()) {
    return { emitted: 0, sent: 0, gaveUp: 0, backlog: 0, oldestPendingMinutes: null };
  }

  const due = await prisma.crmSyncOutbox.findMany({
    where: {
      status: { in: ["pending", "failed"] },
      OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: new Date() } }],
    },
    orderBy: { createdAt: "asc" },
    take: SWEEP_BATCH,
    select: { id: true, subjectRef: true },
  });

  let sent = 0;
  let gaveUp = 0;
  for (const row of due) {
    const result = await emitOutboxRow(row.id);
    if (result.status === "sent") sent += 1;
    if (result.status === "gave_up") {
      gaveUp += 1;
      // ALERTE sur ABANDON DÉFINITIF : ce lead n'arrivera jamais au CRM sans
      // intervention humaine. C'est la seule anomalie de la synchro qui
      // constitue une perte sèche — les autres ne sont que du retard.
      // L'anti-bruit horaire vit dans `alertCrmSync` : dix abandons dans la
      // même heure font UN message, pas dix.
      await alertCrmSync({
        kind: "gave_up",
        subjectRef: row.subjectRef,
        ...(result.error !== undefined ? { detail: result.error } : {}),
      });
    }
  }

  const [oldest, backlog] = await Promise.all([
    prisma.crmSyncOutbox.findFirst({
      where: { status: { in: ["pending", "failed"] } },
      orderBy: { createdAt: "asc" },
      select: { createdAt: true },
    }),
    prisma.crmSyncOutbox.count({ where: { status: { in: ["pending", "failed"] } } }),
  ]);

  // ALERTE de BACKLOG, mesurée au sweep — le seul endroit où la file est
  // regardée dans son ensemble. Seuil FERME du plan : 50.
  if (backlog > CRM_SYNC_BACKLOG_THRESHOLD) {
    await alertCrmSync({ kind: "backlog", count: backlog });
  }

  return {
    emitted: due.length,
    sent,
    gaveUp,
    backlog,
    oldestPendingMinutes: oldest
      ? Math.round((Date.now() - oldest.createdAt.getTime()) / 60_000)
      : null,
  };
}

async function processJob(job: Job<CrmSyncJobData>): Promise<void> {
  if (!isCrmSyncEnabled()) return;

  // La réconciliation quotidienne. Elle ne lève jamais : un échec du batch est
  // lui-même signalé par une alerte (`reconcile_failed`), ce qui vaut mieux
  // qu'un job rouge dont personne ne lit la trace.
  if (job.data.type === "reconcile") {
    await runCrmSyncReconciliation();
    return;
  }

  if (job.data.type === "dossiers") {
    const res = await balayerDossiersClients();
    if (res.emis > 0 || res.erreurs > 0) {
      console.warn(
        `[crm-sync] dossiers clients : ${res.emis} émis, ${res.erreurs} erreur(s) sur ${res.lus} relus`,
      );
    }
    return;
  }

  if (job.data.type === "reseau") {
    const res = await balayerReseauApporteurs(new Date());
    // Compteurs et codes seulement.
    if (res.envoyes > 0 || res.anomalies > 0 || res.arret !== null) {
      console.warn(
        `[crm-reseau] ${res.acquittes} acquitté(s) sur ${res.envoyes} envoi(s), ` +
          `${res.ignores} ignoré(s), ${res.refus} refus, ${res.anomalies} anomalie(s), ` +
          `arrêt ${res.arret ?? "aucun"}`,
      );
    }
    // Juste après la photo : le remplacement d'un candidat par son apporteur passe d'abord. Ne lève pas.
    const cand = await balayerCandidatsReseau(new Date());
    if (cand.envoyes > 0 || cand.anomalies > 0 || cand.arret !== null) {
      console.warn(
        `[crm-reseau] prospects : ${cand.acquittes} acquitté(s) sur ${cand.envoyes} envoi(s), ` +
          `${cand.ignores} ignoré(s), ${cand.refus} refus, ${cand.anomalies} anomalie(s), ` +
          `arrêt ${cand.arret ?? "aucun"}`,
      );
    }
    // APRÈS la photo et les suspensions, qu'elles ne bloquent donc jamais. Ne lève pas.
    const dec = await balayerDeclarationsReseau(new Date());
    if (dec.envoyes > 0 || dec.anomalies > 0 || dec.enAttente > 0 || dec.arret !== null) {
      console.warn(
        `[crm-reseau] déclarations : ${dec.acquittes} acquittée(s) sur ${dec.envoyes} envoi(s), ` +
          `${dec.refus} refus, ${dec.conflits} conflit(s), ${dec.inactifs} apporteur(s) inactif(s), ` +
          `${dec.anomalies} anomalie(s), ` +
          `${dec.enAttente} en attente de la prise de contact, ` +
          `arrêt ${dec.arret ?? "aucun"}`,
      );
    }
    // Ne lève pas.
    const ind = await balayerIndicateursReseau(new Date());
    if (ind.envoyes > 0 || ind.anomalies > 0 || ind.arret !== null) {
      console.warn(
        `[crm-reseau] indicateurs : ${ind.acquittes} acquitté(s) sur ${ind.envoyes} envoi(s), ` +
          `${ind.ignores} ignoré(s), ${ind.inconnus} réponse(s) inconnue(s), ` +
          `${ind.refus} refus, ${ind.conflits} conflit(s), ${ind.anomalies} anomalie(s), ` +
          `arrêt ${ind.arret ?? "aucun"}`,
      );
    }
    // Ne lève pas.
    const dem = await balayerDementisReseau(new Date());
    if (dem.envoyes > 0 || dem.expires > 0 || dem.anomalies > 0 || dem.arret !== null) {
      console.warn(
        `[crm-reseau] démentis : ${dem.acquittes} acquitté(s) sur ${dem.envoyes} envoi(s), ` +
          `${dem.figes} figé(s), ${dem.expires} expiré(s), ${dem.enAttente} en attente, ` +
          `${dem.inattendus} réponse(s) inattendue(s), ${dem.anomalies} anomalie(s), ` +
          `${dem.bloques} bloqué(s), ` +
          `arrêt ${dem.arret ?? "aucun"}`,
      );
    }
    // Ne lève pas.
    const abs = await balayerAbstentionsReseau(new Date());
    if (abs.envoyes > 0 || abs.ecartees > 0 || abs.arret !== null) {
      console.warn(
        `[crm-reseau] ne pas démarcher : ${abs.acquittes} lot(s) acquitté(s) sur ${abs.envoyes}, ` +
          `${abs.refus} refus, ${abs.ecartees} ligne(s) écartée(s), arrêt ${abs.arret ?? "aucun"}`,
      );
    }
    // Apporteurs à ne pas démarcher : nombres seulement, une fois par envoi.
    const app = abs.apporteurs;
    if (app && (abs.envoyes > 0 || abs.arret !== null)) {
      console.warn(
        `[crm-reseau] apporteurs à ne pas démarcher : ${app.lus} lu(s), ${app.envoyees} ligne(s) envoyée(s), ` +
          `${app.sansSiren} sans SIREN, ${app.sirenMalForme} SIREN mal formé(s), ` +
          `${app.essais} essai(s) écarté(s), ${app.effaces} effacé(s) écarté(s), ` +
          `${app.recues} reçue(s) par le CRM`,
      );
    }
    // En dernier. Ne lève pas. Les lignes partent ensuite par le balayage de l'outbox.
    const his = await balayerHistoriqueReseau(new Date());
    if (his.ecrites > 0 || his.arret !== null) {
      console.warn(
        `[crm-reseau] historique : ${his.ecrites} ligne(s) mise(s) en file, ` +
          `arrêt ${his.arret ?? "aucun"}`,
      );
    }
    return;
  }

  if (job.data.type === "sweep" || !job.data.outboxId) {
    const res = await sweepCrmSyncOutbox();
    // On ne journalise QUE ce qui s'est passé : un « rien à faire » toutes les
    // 10 minutes noierait les logs (144 lignes/jour) sans jamais rien apprendre.
    if (res.emitted > 0) {
      console.warn(
        `[crm-sync] balayage : ${res.sent}/${res.emitted} émis, ${res.gaveUp} abandon(s), ` +
          `file ${res.backlog}, retard max ${res.oldestPendingMinutes ?? 0} min`,
      );
    }
    return;
  }

  const result = await emitOutboxRow(job.data.outboxId);
  if (result.status === "gave_up") {
    console.error(
      `[crm-sync] abandon définitif de ${job.data.outboxId} (HTTP ${result.httpStatus ?? "?"}) : ${result.error ?? ""}`,
    );
    // Même alerte que dans le balayage : un abandon reste un abandon, qu'il
    // survienne à la première tentative ou à la huitième.
    await alertCrmSync({
      kind: "gave_up",
      ...(result.error !== undefined ? { detail: result.error } : {}),
    });
  }
}

let workerInstance: Worker<CrmSyncJobData> | null = null;

export function startCrmSyncWorker(): Worker<CrmSyncJobData> {
  if (workerInstance) return workerInstance;
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) throw new Error("REDIS_URL not set — crm-sync-worker cannot start");

  workerInstance = new Worker<CrmSyncJobData>(CRM_SYNC_QUEUE_NAME, processJob, {
    connection: { url: redisUrl },
    // concurrency 1 : deux passages simultanés reprendraient les mêmes lignes
    // « dues » et enverraient l'événement deux fois. Le CRM est idempotent
    // (`event_id`), donc aucun doublon en base — mais deux fois le trafic et
    // des compteurs faux, pour rien.
    concurrency: 1,
    lockDuration: 120_000,
    removeOnComplete: { count: 100 },
    removeOnFail: { count: 200 },
  });

  workerInstance.on("failed", (job, err) => {
    console.error(`[crm-sync-worker] job ${job?.id} failed:`, err);
    captureWorkerError("crm-sync", CRM_SYNC_QUEUE_NAME, job, err);
  });

  return workerInstance;
}

export async function stopCrmSyncWorker(): Promise<void> {
  if (workerInstance) {
    await workerInstance.close();
    workerInstance = null;
  }
}
