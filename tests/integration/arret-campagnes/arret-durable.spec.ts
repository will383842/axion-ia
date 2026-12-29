/**
 * UNE CAMPAGNE ARRÊTÉE NE REPART PAS, contre un VRAI Postgres migré et un VRAI Redis
 * (`pnpm test:integration tests/integration/arret-campagnes`). En pause, archivée ou annulée : ni le
 * balayage des jobs figés, ni la reprise des échecs ne remettent ses articles dans la file, et le
 * worker n'écrit rien. La reprise d'une pause les fait repartir, une seule fois. Campagne annulée ou
 * archivée : les gestes de la console sont refusés avant toute écriture, et un article déjà écrit
 * revient à la relecture.
 *
 * Aucune clé, aucun appel payant. Sans `DATABASE_URL` ni `REDIS_URL`, ce fichier ÉCHOUE. Il est hors
 * de `tests/integration/campagnes`, que Gate D joue avec Postgres mais sans Redis.
 */

import { Queue, QueueEvents } from "bullmq";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import {
  DEFAULT_RECOVERY_SETTINGS,
  drainFailedJobs,
  sweepStuckJobs,
  sweepStrandedQualityJobs,
} from "@/server/content-gen/recovery/backlog-recovery";
import { pauseCampaign } from "@/server/actions/content-gen/coverage";
import { retryAllFailed, retryJob } from "@/server/actions/content-gen/jobs";
import { requestEdits } from "@/server/actions/content-gen/review";
import { MESSAGE_CAMPAGNE_FERMEE } from "@/server/content-gen/campaigns/campagne-arretee";
import {
  startQualityImproverWorker,
  stopQualityImproverWorker,
} from "@/server/queue/workers/content-quality-improver-worker";
import { startContentGenWorker } from "@/server/queue/workers/content-gen-worker";
import {
  startOrchestratorWorker,
  stopOrchestratorWorker,
} from "@/server/queue/workers/content-orchestrator-worker";

// La session n'est pas jouée ici : `next-auth` ne se charge pas hors de Next.
vi.mock("@/auth", () => ({ auth: async () => null }));
vi.mock("@/server/actions/content-gen/_auth", () => {
  const session = async () => ({ userId: "u", email: "a@example.test", role: "super_admin" });
  return { requireAdmin: session, requireSuperAdmin: session };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
vi.mock("@/server/content-gen/shared/activity-log", () => ({ logActivity: vi.fn() }));

const PREFIXE = "essai-arret-";
const connection = { url: process.env["REDIS_URL"]! };
let queue: Queue;
let numero = 0;

type Arret = "active" | "pause" | "archivee" | "annulee" | "terminee";

function etatCampagne(arret: Arret) {
  return {
    status: (
      {
        active: "running",
        pause: "paused",
        archivee: "running",
        annulee: "cancelled",
        terminee: "completed",
      } as const
    )[arret],
    archivedAt: arret === "archivee" ? new Date() : null,
  };
}

async function campagne(arret: Arret): Promise<string> {
  numero += 1;
  const c = await prisma.coverageCampaign.create({
    data: {
      name: `${PREFIXE}${numero}`,
      ...etatCampagne(arret),
      scope: "national",
      totalTargetCount: 9,
      typeDistribution: { blog_from_keywords: 100 },
      audienceMix: { "PME:entreprise_privee": 100 },
    },
    select: { id: true },
  });
  return c.id;
}

/** Job vieux de `ageHeures` (créé et modifié), donc « figé » pour le balayage. */
async function job(
  campaignId: string | null,
  extra: {
    status?: "queued" | "failed" | "needs_review" | "quality_improving";
    retryCount?: number;
    ageHeures?: number;
    message?: string;
    sortie?: Record<string, unknown>;
  } = {},
): Promise<string> {
  numero += 1;
  const date = new Date(Date.now() - (extra.ageHeures ?? 2) * 3_600_000);
  const j = await prisma.contentGenJob.create({
    data: {
      idempotencyKey: `${PREFIXE}${numero}`,
      contentType: "blog_from_keywords",
      primaryProvider: "openai",
      inputPayload: {},
      campaignId,
      status: extra.status ?? "queued",
      retryCount: extra.retryCount ?? 0,
      ...(extra.status === "failed" ? { errorMessage: "429 insufficient_quota" } : {}),
      ...(extra.message ? { errorMessage: extra.message } : {}),
      ...(extra.sortie ? { outputJsonRaw: extra.sortie as never } : {}),
      createdAt: date,
      updatedAt: date,
    },
    select: { id: true },
  });
  return j.id;
}

const ligne = (id: string) => prisma.contentGenJob.findUniqueOrThrow({ where: { id } });
const enFile = async (id: string) => (await queue.getJob(`gen-${id}`)) !== undefined;

async function purger(): Promise<void> {
  await prisma.contentGenJob.deleteMany({ where: { idempotencyKey: { startsWith: PREFIXE } } });
  await prisma.coverageCampaign.deleteMany({ where: { name: { startsWith: PREFIXE } } });
  await queue.obliterate({ force: true });
}

beforeAll(async () => {
  if (!process.env["DATABASE_URL"] || !process.env["REDIS_URL"]) {
    throw new Error("DATABASE_URL et REDIS_URL requis");
  }
  queue = new Queue("content-gen", { connection });
});
beforeEach(purger);
afterAll(async () => {
  await purger();
  await queue.close();
});

const REGLAGES = { ...DEFAULT_RECOVERY_SETTINGS, maxPerTick: 5, maxPerDay: 1000 };
const ARRETS = ["pause", "archivee", "annulee"] as const;

describe("balayage des jobs figés", () => {
  it.each(ARRETS)("campagne %s : rien n'est remis en file ni clos", async (arret) => {
    const id = await job(await campagne(arret));
    const epuise = await job(await campagne(arret), { retryCount: 3 });

    const r = await sweepStuckJobs(queue, REGLAGES);

    expect(r).toMatchObject({ requeued: 0, closed: 0 });
    expect(await enFile(id)).toBe(false);
    expect(await ligne(id)).toMatchObject({ status: "queued", retryCount: 0 });
    expect(await ligne(epuise)).toMatchObject({ status: "queued", retryCount: 3 });
  });

  it("pause puis reprise : l'article resté en base repart, une seule fois", async () => {
    const c = await campagne("pause");
    const id = await job(c);
    expect((await sweepStuckJobs(queue, REGLAGES)).requeued).toBe(0);

    await prisma.coverageCampaign.update({ where: { id: c }, data: etatCampagne("active") });

    expect((await sweepStuckJobs(queue, REGLAGES)).requeued).toBe(1);
    expect((await sweepStuckJobs(queue, REGLAGES)).requeued).toBe(0);
    expect(await enFile(id)).toBe(true);
    expect(await ligne(id)).toMatchObject({ status: "queued", retryCount: 1 });
  });

  it("sans campagne, campagne en cours ou terminée : comportement inchangé", async () => {
    const ids = [
      await job(null),
      await job(await campagne("active")),
      await job(await campagne("terminee")),
    ];
    expect((await sweepStuckJobs(queue, REGLAGES)).requeued).toBe(3);
    for (const id of ids) expect(await enFile(id)).toBe(true);
  });

  it("la fenêtre n'est pas affamée par des jobs arrêtés plus anciens", async () => {
    const arretee = await campagne("pause");
    for (let i = 0; i < 25; i++) await job(arretee, { ageHeures: 48 });
    const libre = await job(null);

    expect((await sweepStuckJobs(queue, REGLAGES)).requeued).toBe(1);
    expect(await enFile(libre)).toBe(true);
  });
});

describe("reprise des échecs", () => {
  it("les échecs des campagnes arrêtées restent en échec, les autres repartent", async () => {
    const arretes = [];
    for (const a of ARRETS) arretes.push(await job(await campagne(a), { status: "failed" }));
    const libres = [
      await job(null, { status: "failed" }),
      await job(await campagne("active"), { status: "failed" }),
    ];

    expect((await drainFailedJobs(queue, REGLAGES)).requeued).toBe(2);
    for (const id of arretes) {
      expect(await enFile(id)).toBe(false);
      expect(await ligne(id)).toMatchObject({ status: "failed", retryCount: 0 });
    }
    for (const id of libres) expect(await enFile(id)).toBe(true);
  });
});

describe("worker : dernière vérification avant tout appel payant", () => {
  async function executer(id: string): Promise<void> {
    const events = new QueueEvents("content-gen", { connection });
    await events.waitUntilReady();
    const worker = startContentGenWorker();
    if (worker.isPaused()) worker.resume();
    const tache = await queue.add(
      "generate",
      {
        contentGenJobId: id,
        contentType: "blog_from_keywords",
        targetSearchIntent: "informational",
        inputPayload: {},
      },
      { jobId: `gen-${id}` },
    );
    await tache.waitUntilFinished(events, 30_000);
    await events.close();
    expect(worker).toBeDefined();
  }

  it("campagne en pause après la mise en file : remis en attente, puis repart une seule fois", async () => {
    const c = await campagne("pause");
    // Déjà à son 3e essai : la pause ne doit pas le faire clore en échec à la reprise.
    const id = await job(c, { retryCount: 3 });

    await executer(id);

    expect(await ligne(id)).toMatchObject({
      status: "queued",
      retryCount: 3,
      startedAt: null,
      costUsd: null,
    });
    expect(await prisma.costLedger.count({ where: { jobId: id } })).toBe(0);
    expect((await prisma.coverageCampaign.findUniqueOrThrow({ where: { id: c } })).status).toBe(
      "paused",
    );

    await prisma.coverageCampaign.update({ where: { id: c }, data: etatCampagne("active") });
    await prisma.contentGenJob.update({
      where: { id },
      data: { updatedAt: new Date(Date.now() - 2 * 3_600_000) },
    });
    await startContentGenWorker().pause();

    expect(await sweepStuckJobs(queue, REGLAGES)).toMatchObject({ requeued: 1, closed: 0 });
    expect(await sweepStuckJobs(queue, REGLAGES)).toMatchObject({ requeued: 0, closed: 0 });
    expect(await enFile(id)).toBe(true);
    const comptes = await queue.getJobCounts("waiting", "paused", "delayed", "prioritized");
    expect(Object.values(comptes).reduce((a, b) => a + b, 0)).toBe(1);
    expect(await ligne(id)).toMatchObject({ status: "queued", errorMessage: null });
  });
});

/** Brouillon déjà payé : la génération a eu lieu, l'aval n'est pas terminé. */
const BROUILLON = { generationTerminee: true, title: "Titre payé", bodyHtml: "<p>Texte payé</p>" };
const FERMEES = ["archivee", "annulee"] as const;

/** Un job dont le worker a fini : la tâche est attendue jusqu'au bout. */
async function passerAuWorker(id: string): Promise<void> {
  const events = new QueueEvents("content-gen", { connection });
  await events.waitUntilReady();
  const worker = startContentGenWorker();
  if (worker.isPaused()) worker.resume();
  const tache = await queue.add(
    "generate",
    {
      contentGenJobId: id,
      contentType: "blog_from_keywords",
      targetSearchIntent: "informational",
      inputPayload: {},
    },
    { jobId: `gen-${id}`, attempts: 1 },
  );
  await tache.waitUntilFinished(events, 30_000).catch(() => undefined);
  await events.close();
}

describe("worker : campagne annulée ou archivée", () => {
  it.each(FERMEES)(
    "%s, article déjà écrit : revient à la relecture, texte gardé",
    async (arret) => {
      const id = await job(await campagne(arret), {
        status: "quality_improving",
        sortie: BROUILLON,
      });
      await prisma.reviewQueue.create({ data: { jobId: id, status: "needs_edits" } });

      await passerAuWorker(id);

      const l = await ligne(id);
      expect(l.status).toBe("needs_review");
      expect(l.errorMessage).toMatch(/^campagne_fermee/);
      expect(l.outputJsonRaw).toMatchObject(BROUILLON);
      expect((await prisma.reviewQueue.findUniqueOrThrow({ where: { jobId: id } })).status).toBe(
        "pending",
      );
      expect(await prisma.costLedger.count({ where: { jobId: id } })).toBe(0);
    },
  );

  it.each(FERMEES)("%s, rien d'écrit : clos en cancelled avec motif", async (arret) => {
    const id = await job(await campagne(arret));

    await passerAuWorker(id);

    const l = await ligne(id);
    expect(l).toMatchObject({ status: "cancelled", startedAt: null });
    expect(l.errorMessage).toMatch(/^campagne_fermee/);
  });

  it.each(["terminee", null] as const)("campagne %s : le worker continue", async (arret) => {
    const id = await job(arret ? await campagne(arret) : null);

    await passerAuWorker(id);

    // Pas de base de connaissances ici : le traitement s'arrête après la garde de campagne, sans
    // appel payant. Le job n'est ni mis en attente ni clos pour sa campagne.
    const l = await ligne(id);
    expect(l.status).not.toBe("queued");
    expect(l.errorMessage ?? "").not.toMatch(/campagne_/);
    expect(await prisma.costLedger.count({ where: { jobId: id } })).toBe(0);
  });
});

describe("console : campagne annulée ou archivée", () => {
  it.each(FERMEES)("%s : la relance seule refuse sans effacer le brouillon", async (arret) => {
    const id = await job(await campagne(arret), { status: "failed", sortie: BROUILLON });

    expect(await retryJob(id)).toEqual({ ok: false, message: MESSAGE_CAMPAGNE_FERMEE });

    expect(await ligne(id)).toMatchObject({
      status: "failed",
      retryCount: 0,
      outputJsonRaw: BROUILLON,
    });
    expect(await enFile(id)).toBe(false);
  });

  it("la relance en lot ignore ces campagnes et dit combien", async () => {
    const ferme = await job(await campagne("annulee"), { status: "failed", sortie: BROUILLON });
    await job(await campagne("archivee"), { status: "failed" });
    const libre = await job(null, { status: "failed" });

    const r = await retryAllFailed();

    expect(r).toMatchObject({ ok: true, count: 1 });
    expect(r.message).toContain("2 échec(s) ignoré(s)");
    expect(await ligne(ferme)).toMatchObject({ status: "failed", outputJsonRaw: BROUILLON });
    expect(await enFile(libre)).toBe(true);
  });

  it.each(FERMEES)("%s : la demande de modifications ne change rien", async (arret) => {
    const id = await job(await campagne(arret), { status: "needs_review", sortie: BROUILLON });
    const fiche = await prisma.reviewQueue.create({ data: { jobId: id, status: "pending" } });

    const r = await requestEdits(fiche.id, "Raccourcir nettement l'introduction.");

    expect(r.ok).toBe(false);
    expect(r.message).toContain(MESSAGE_CAMPAGNE_FERMEE);
    expect((await ligne(id)).status).toBe("needs_review");
    expect((await prisma.reviewQueue.findUniqueOrThrow({ where: { id: fiche.id } })).status).toBe(
      "pending",
    );
  });
});

describe("mise en pause puis reprise d'articles jamais exécutés", () => {
  async function cycle(c: string, id: string): Promise<void> {
    // Worker en pause : il ne doit pas prendre le job remis en file entre deux cycles.
    await startContentGenWorker().pause();
    await prisma.coverageCampaign.update({ where: { id: c }, data: etatCampagne("active") });
    await pauseCampaign(c);
    await prisma.coverageCampaign.update({ where: { id: c }, data: etatCampagne("active") });
    await prisma.contentGenJob.update({
      where: { id },
      data: { updatedAt: new Date(Date.now() - 2 * 3_600_000) },
    });
    expect(await sweepStuckJobs(queue, REGLAGES)).toMatchObject({ requeued: 1, closed: 0 });
  }

  it("trois cycles sans tourner : un seul essai compté, jamais clos", async () => {
    const c = await campagne("active");
    const id = await job(c);

    for (let i = 0; i < 3; i++) await cycle(c, id);

    expect(await ligne(id)).toMatchObject({ status: "queued", retryCount: 1, errorMessage: null });
  });

  it("déjà à 3 essais : pas clos à la reprise, et le report de plafond est gardé", async () => {
    const c = await campagne("active");
    const id = await job(c, { retryCount: 3, message: "report_plafond_jour: 1/7" });

    await cycle(c, id);

    expect(await ligne(id)).toMatchObject({
      status: "queued",
      retryCount: 3,
      errorMessage: "report_plafond_jour: 1/7",
    });
  });
});

describe("juge qualité : campagne arrêtée", () => {
  it.each(ARRETS)("%s : le balayage ne le réinjecte pas", async (arret) => {
    const id = await job(await campagne(arret), {
      status: "quality_improving",
      sortie: BROUILLON,
    });
    const juge = new Queue("content-quality-improver", { connection });
    await juge.obliterate({ force: true });

    expect((await sweepStrandedQualityJobs(juge, REGLAGES)).requeued).toBe(0);

    // Annulée ou archivée : rendu à la relecture. En pause : attend la reprise.
    expect((await ligne(id)).status).toBe(arret === "pause" ? "quality_improving" : "needs_review");
    await juge.close();
  });

  it.each(ARRETS)("%s : la tâche déjà en file n'appelle pas le juge", async (arret) => {
    const id = await job(await campagne(arret), {
      status: "quality_improving",
      sortie: BROUILLON,
    });
    const juge = new Queue("content-quality-improver", { connection });
    await juge.obliterate({ force: true });
    const events = new QueueEvents("content-quality-improver", { connection });
    await events.waitUntilReady();
    startQualityImproverWorker();

    const tache = await juge.add(
      "improve",
      { contentGenJobId: id, previousScore: 40 },
      { jobId: `quality-${id}-a0`, attempts: 1 },
    );
    await tache.waitUntilFinished(events, 30_000);

    expect((await ligne(id)).status).toBe("needs_review");
    expect((await prisma.reviewQueue.findUniqueOrThrow({ where: { jobId: id } })).status).toBe(
      "pending",
    );
    const journal = await prisma.generationLog.findMany({ where: { jobId: id } });
    expect(journal.map((l) => l.message)).toContain(
      "Campagne arrêtée : juge non appelé, article rendu à la relecture",
    );
    expect(await prisma.costLedger.count({ where: { jobId: id } })).toBe(0);
    await events.close();
    await stopQualityImproverWorker();
    await juge.close();
  });
});

describe("plafond du jour après une reprise", () => {
  const DIX_HEURES_TRENTE = new Date("2026-06-15T18:30:00Z");
  afterEach(async () => {
    vi.useRealTimers();
    await stopOrchestratorWorker();
    await prisma.contentGenConfig.deleteMany({ where: { key: "daily_generation_cap" } });
  });

  it("plafond 2, huit articles de l'avant-veille : huit passages n'en relancent qu'un", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(DIX_HEURES_TRENTE);
    // Le contenu ne s'écrit pas ici : le worker reste en pause, seuls les enfilages comptent.
    await startContentGenWorker().pause();
    await prisma.contentGenConfig.upsert({
      where: { key: "daily_generation_cap" },
      create: { key: "daily_generation_cap", value: { maxPerDay: 2 } },
      update: { value: { maxPerDay: 2 } },
    });
    const c = await campagne("active");
    await prisma.coverageCampaign.update({ where: { id: c }, data: { generatedCount: 9 } });
    const ids: string[] = [];
    for (let i = 0; i < 8; i++) ids.push(await job(c, { ageHeures: 48 }));

    await pauseCampaign(c);
    await prisma.coverageCampaign.update({ where: { id: c }, data: etatCampagne("active") });
    await prisma.contentGenJob.updateMany({
      where: { id: { in: ids } },
      data: { updatedAt: new Date(Date.now() - 2 * 3_600_000) },
    });

    const orchestrateur = new Queue("content-orchestrator", { connection });
    await orchestrateur.obliterate({ force: true });
    const evenements = new QueueEvents("content-orchestrator", { connection });
    await evenements.waitUntilReady();
    startOrchestratorWorker();
    const enFileApres: number[] = [];
    for (let i = 0; i < 8; i++) {
      await (await orchestrateur.add("tick", {})).waitUntilFinished(evenements);
      enFileApres.push((await Promise.all(ids.map(enFile))).filter(Boolean).length);
    }
    await evenements.close();
    await orchestrateur.close();

    expect(enFileApres).toEqual([1, 1, 1, 1, 1, 1, 1, 1]);
  });
});
