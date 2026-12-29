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
import {
  archiveCampaign,
  pauseCampaign,
  resumeCampaign,
} from "@/server/actions/content-gen/coverage";
import { regenerateTier1Corpus } from "@/server/actions/content-gen/regenerate";
import { countConsumedToday } from "@/server/content-gen/recovery/backlog-recovery";
import { debutJourParis } from "@/server/content-gen/plan-365/jour";
import { retryAllFailed, retryJob } from "@/server/actions/content-gen/jobs";
import { requestEdits } from "@/server/actions/content-gen/review";
import {
  MESSAGE_CAMPAGNE_FERMEE,
  MOTIF_CAMPAGNE_ARRETEE,
} from "@/server/content-gen/campaigns/campagne-arretee";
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

/** Brouillon déjà payé : la génération a eu lieu, l'aval n'est pas terminé. */
const BROUILLON = { generationTerminee: true, title: "Titre payé", bodyHtml: "<p>Texte payé</p>" };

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

describe("campagne supprimée : rien d'automatique ne dépense pour elle", () => {
  const DETACHE = { campaignName: `${PREFIXE}supprimee`, slotIndex: 1 };

  /** Job détaché par la suppression : campagne nulle, seule sa charge dit d'où il vient. */
  async function detache(extra: Parameters<typeof job>[1] = {}): Promise<string> {
    const id = await job(null, extra);
    const l = await ligne(id);
    await prisma.contentGenJob.update({
      where: { id },
      data: { inputPayload: DETACHE, updatedAt: l.updatedAt },
    });
    return id;
  }

  it("reprise des échecs : ses échecs restent, ceux sans campagne repartent", async () => {
    const supprime = await detache({ status: "failed" });
    const libre = await job(null, { status: "failed" });

    expect((await drainFailedJobs(queue, REGLAGES)).requeued).toBe(1);
    expect(await ligne(supprime)).toMatchObject({ status: "failed", retryCount: 0 });
    expect(await enFile(supprime)).toBe(false);
    expect(await enFile(libre)).toBe(true);
    // À l'unité, à la main : toujours possible.
    await retryJob(supprime);
    expect(await enFile(supprime)).toBe(true);
  });

  it("la fenêtre de lecture n'est pas remplie par ses échecs, plus anciens", async () => {
    const date = new Date(Date.now() - 48 * 3_600_000);
    // Plus que le plafond de lecture d'un passage (600).
    await prisma.contentGenJob.createMany({
      data: Array.from({ length: 601 }, (_, i) => ({
        idempotencyKey: `${PREFIXE}detache-${i}`,
        contentType: "blog_from_keywords" as const,
        primaryProvider: "openai" as const,
        inputPayload: DETACHE,
        status: "failed" as const,
        errorMessage: "429 insufficient_quota",
        createdAt: date,
        updatedAt: date,
      })),
    });
    const libre = await job(null, { status: "failed" });

    expect((await drainFailedJobs(queue, REGLAGES)).requeued).toBe(1);
    expect(await enFile(libre)).toBe(true);
  });

  it("balayage des jobs figés : ni remis en file ni clos", async () => {
    const supprime = await detache();
    const libre = await job(null);

    expect(await sweepStuckJobs(queue, REGLAGES)).toMatchObject({ requeued: 1, closed: 0 });
    expect(await enFile(supprime)).toBe(false);
    expect(await enFile(libre)).toBe(true);
  });

  it("boucle qualité : le juge n'est pas rappelé pour son article", async () => {
    const juge = new Queue("content-quality-improver", { connection });
    await juge.obliterate({ force: true });
    const supprime = await detache({ status: "quality_improving", sortie: BROUILLON });
    const libre = await job(null, { status: "quality_improving", sortie: BROUILLON });

    expect((await sweepStrandedQualityJobs(juge, REGLAGES)).requeued).toBe(1);
    expect(await juge.getJob(`quality-${supprime}-a0`)).toBeUndefined();
    expect(await juge.getJob(`quality-${libre}-a0`)).toBeDefined();
    await juge.obliterate({ force: true });
    await juge.close();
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

  it("campagne supprimée : « Relancer tous les échecs » ne paie pas ses échecs détachés", async () => {
    // La suppression a détaché le job (campagne nulle) : seule sa charge dit d'où il vient.
    const detache = await job(null, { status: "failed" });
    await prisma.contentGenJob.update({
      where: { id: detache },
      data: { inputPayload: { campaignName: `${PREFIXE}supprimee`, slotIndex: 1 } },
    });
    // Régénération d'un article publié, détachée elle aussi mais demandée à la main.
    const regen = await job(null, { status: "failed" });
    await prisma.contentGenJob.update({
      where: { id: regen },
      data: { inputPayload: { campaignName: "x", refreshArticleId: "a1" } },
    });
    const libre = await job(null, { status: "failed" });

    const r = await retryAllFailed();

    expect(r).toMatchObject({ ok: true, count: 2 });
    expect(r.message).toContain("1 échec(s) ignoré(s) : leur campagne a été supprimée");
    expect(await ligne(detache)).toMatchObject({ status: "failed" });
    expect(await enFile(detache)).toBe(false);
    expect(await enFile(regen)).toBe(true);
    expect(await enFile(libre)).toBe(true);
    // À l'unité, à la main : toujours possible.
    await retryJob(detache);
    expect(await enFile(detache)).toBe(true);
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

const REPORT = "report_plafond_jour: 1/7";
const consommes = async () => (await countConsumedToday(debutJourParis(new Date()))).consumedToday;

describe("décompte du jour : une écriture due à l'arrêt ne consomme pas le plafond", () => {
  const VINGT_HEURES_TRENTE = new Date("2026-06-15T18:30:00Z");
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(VINGT_HEURES_TRENTE);
    // Rien ne s'écrit ici : seuls les enfilages et le décompte comptent.
    await startContentGenWorker().pause();
    await prisma.contentGenConfig.upsert({
      where: { key: "daily_generation_cap" },
      create: { key: "daily_generation_cap", value: { maxPerDay: 2 } },
      update: { value: { maxPerDay: 2 } },
    });
  });
  afterEach(async () => {
    vi.useRealTimers();
    await prisma.contentGenConfig.deleteMany({ where: { key: "daily_generation_cap" } });
  });

  /** Huit articles créés et relancés un jour précédent, en attente de budget. */
  async function huitReportes(c: string): Promise<string[]> {
    const ids: string[] = [];
    for (let i = 0; i < 8; i++) {
      ids.push(await job(c, { ageHeures: 48, retryCount: 1, message: REPORT }));
    }
    return ids;
  }

  /** Entrées posées : à lancer tout de suite, ou programmées un jour suivant. */
  async function entrees(ids: string[]): Promise<{ tout_de_suite: number; programmes: number }> {
    const r = { tout_de_suite: 0, programmes: 0 };
    for (const id of ids) {
      const e = await queue.getJob(`gen-${id}`);
      if (!e) continue;
      if ((await e.getState()) === "delayed") r.programmes += 1;
      else r.tout_de_suite += 1;
    }
    return r;
  }

  async function pauseEtReprise(c: string): Promise<void> {
    expect(await pauseCampaign(c)).toEqual({ ok: true });
    // La console demande d'abord de confirmer la dépense : la reprise se fait en deux temps.
    let reprise = await resumeCampaign(c);
    if (!reprise.ok && "confirmation" in reprise && reprise.confirmation) {
      const { montants } = reprise.confirmation;
      reprise = await resumeCampaign(c, { confirmee: true, montants });
    }
    expect(reprise).toMatchObject({ ok: true });
  }

  it("plafond 2, huit reportés d'un jour précédent : deux repartent, six sont programmés", async () => {
    const c = await campagne("active");
    const ids = await huitReportes(c);

    await pauseEtReprise(c);

    expect(await entrees(ids)).toEqual({ tout_de_suite: 2, programmes: 6 });
  });

  it("deux pauses et reprises le même jour : même résultat, motif jamais doublé", async () => {
    const c = await campagne("active");
    const ids = await huitReportes(c);

    await pauseEtReprise(c);
    await pauseEtReprise(c);

    expect(await entrees(ids)).toEqual({ tout_de_suite: 2, programmes: 6 });
    expect(await consommes()).toBe(0);
    expect((await ligne(ids[0]!)).errorMessage).toBe(`${REPORT} | ${MOTIF_CAMPAGNE_ARRETEE}`);
  });

  it("huit articles mis en pause sans avoir tourné : aucun n'est compté aujourd'hui", async () => {
    const c = await campagne("active");
    await huitReportes(c);
    expect(await consommes()).toBe(0);

    await pauseCampaign(c);

    expect(await consommes()).toBe(0);
  });

  it.each(["pause", "archivage"] as const)(
    "%s : le motif est posé sans toucher updatedAt",
    async (geste) => {
      const c = await campagne("active");
      const reporte = await job(c, { ageHeures: 48, retryCount: 1, message: REPORT });
      const simple = await job(c, { ageHeures: 48, retryCount: 1 });
      const autre = await job(await campagne("active"), { ageHeures: 48 });
      const echec = await job(c, { ageHeures: 48, status: "failed" });
      const avant = await Promise.all([reporte, simple, autre, echec].map(ligne));

      if (geste === "pause") await pauseCampaign(c);
      else await archiveCampaign(c);

      const apres = await Promise.all([reporte, simple, autre, echec].map(ligne));
      expect(apres.map((l) => l.updatedAt)).toEqual(avant.map((l) => l.updatedAt));
      expect(apres.map((l) => l.errorMessage)).toEqual([
        `${REPORT} | ${MOTIF_CAMPAGNE_ARRETEE}`,
        MOTIF_CAMPAGNE_ARRETEE,
        null,
        "429 insufficient_quota",
      ]);
    },
  );
});

// Horloge réelle : une date figée ralentit la prise des tâches par BullMQ.
describe("décompte du jour : le worker et le juge n'ajoutent rien", () => {
  // Le worker d'écriture prend au plus 10 tâches par minute : compteur remis à zéro entre deux essais.
  beforeEach(async () => {
    await queue.removeRateLimitKey();
  });

  it("worker, pause : l'article qui n'a pas tourné n'est pas compté", async () => {
    const id = await job(await campagne("pause"), {
      ageHeures: 48,
      retryCount: 1,
      message: REPORT,
    });
    const avant = await ligne(id);

    await passerAuWorker(id);

    const l = await ligne(id);
    expect(l.errorMessage).toContain(MOTIF_CAMPAGNE_ARRETEE);
    expect(l.updatedAt).toEqual(avant.updatedAt);
    expect(await consommes()).toBe(0);
  });

  it("worker, pause : l'article réellement commencé aujourd'hui reste compté", async () => {
    const id = await job(await campagne("pause"), { ageHeures: 48, retryCount: 1 });
    await prisma.contentGenJob.update({ where: { id }, data: { startedAt: new Date() } });
    expect(await consommes()).toBe(1);

    await passerAuWorker(id);

    expect(await consommes()).toBe(1);
  });

  it("worker, campagne fermée : l'article rendu à la relecture n'est pas compté", async () => {
    const id = await job(await campagne("annulee"), {
      ageHeures: 48,
      retryCount: 1,
      status: "quality_improving",
      sortie: BROUILLON,
    });

    await passerAuWorker(id);

    expect((await ligne(id)).status).toBe("needs_review");
    expect(await consommes()).toBe(0);
  });

  it("balayage du juge, campagne fermée : rendu à la relecture sans être compté", async () => {
    const id = await job(await campagne("archivee"), {
      ageHeures: 48,
      retryCount: 1,
      status: "quality_improving",
      sortie: BROUILLON,
    });
    const juge = new Queue("content-quality-improver", { connection });

    await sweepStrandedQualityJobs(juge, REGLAGES);

    expect((await ligne(id)).status).toBe("needs_review");
    expect(await consommes()).toBe(0);
    await juge.close();
  });

  it.each(["pause", "annulee"] as const)(
    "tâche du juge, campagne %s : rendu à la relecture sans être compté",
    async (arret) => {
      const id = await job(await campagne(arret), {
        ageHeures: 48,
        retryCount: 1,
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
      expect(await consommes()).toBe(0);
      await events.close();
      await stopQualityImproverWorker();
      await juge.close();
    },
  );
});

describe("lot de régénération : les campagnes en pause ne prennent pas de place", () => {
  // Le worker d'écriture prend au plus 10 tâches par minute : compteur remis à zéro entre deux essais.
  beforeEach(async () => {
    await queue.removeRateLimitKey();
  });

  const SLUG = `${PREFIXE}regen-`;
  const nettoyer = async () => {
    const articles = await prisma.article.findMany({
      where: { translations: { some: { slug: { startsWith: SLUG } } } },
      select: { id: true },
    });
    for (const { id } of articles) {
      await prisma.contentGenJob.deleteMany({
        where: { inputPayload: { path: ["refreshArticleId"], equals: id } },
      });
    }
    await prisma.article.deleteMany({ where: { id: { in: articles.map((a) => a.id) } } });
  };
  afterEach(nettoyer);

  /** Article publié, issu d'un job de campagne ; `jours` : âge du dernier rafraîchissement. */
  async function article(arret: Arret, jours: number): Promise<string> {
    const source = await job(await campagne(arret), { status: "needs_review" });
    await prisma.contentGenJob.update({ where: { id: source }, data: { status: "published" } });
    const date = new Date(Date.now() - jours * 86_400_000);
    numero += 1;
    const a = await prisma.article.create({
      data: {
        status: "published",
        publishedAt: date,
        updatedAt: date,
        indexationTier: "tier_1_indexable",
        generatedByJobId: source,
        translations: {
          create: {
            locale: "fr",
            title: `Essai ${numero}`,
            slug: `${SLUG}${numero}`,
            body: "<p>Texte</p>",
          },
        },
      },
      select: { id: true },
    });
    return a.id;
  }

  it("le plus ancien est en pause : le lot de un prend le suivant ; une campagne fermée reste prise", async () => {
    await startContentGenWorker().pause();
    await article("pause", 30);
    const fermee = await article("annulee", 20);
    const active = await article("active", 10);

    const premier = await regenerateTier1Corpus({ limit: 1 });
    expect(premier).toMatchObject({ requested: 1, enqueued: 1, skipped: 0 });
    expect(premier.results[0]?.articleId).toBe(fermee);

    const second = await regenerateTier1Corpus({ limit: 1 });
    expect(second).toMatchObject({ requested: 1, enqueued: 1, skipped: 0 });
    expect(second.results[0]?.articleId).toBe(active);
  });
});

/** Fait échouer, dans la vraie base, la création de la fiche de relecture d'un seul job. */
async function refuserLaFiche(jobId: string): Promise<void> {
  if (!/^[0-9a-z-]+$/i.test(jobId)) throw new Error("identifiant inattendu");
  await prisma.$executeRawUnsafe(`
    CREATE OR REPLACE FUNCTION essai_refus_fiche() RETURNS trigger AS $$
    BEGIN
      IF NEW."jobId"::text = '${jobId}' THEN RAISE EXCEPTION 'essai : fiche refusée'; END IF;
      RETURN NEW;
    END $$ LANGUAGE plpgsql`);
  await prisma.$executeRawUnsafe(
    `CREATE TRIGGER essai_refus_fiche BEFORE INSERT ON "review_queue"
     FOR EACH ROW EXECUTE FUNCTION essai_refus_fiche()`,
  );
}

async function accepterLesFiches(): Promise<void> {
  await prisma.$executeRawUnsafe(`DROP TRIGGER IF EXISTS essai_refus_fiche ON "review_queue"`);
  await prisma.$executeRawUnsafe(`DROP FUNCTION IF EXISTS essai_refus_fiche()`);
}

describe("campagne fermée : l'article rendu à la relecture a toujours sa fiche", () => {
  beforeEach(async () => {
    await queue.removeRateLimitKey();
  });
  afterEach(accepterLesFiches);

  const AGES = [2, 29, 31, 40] as const;
  const fiches = (jobId: string) => prisma.reviewQueue.findMany({ where: { jobId } });

  /** Article en boucle qualité depuis `jours` jours, campagne mise en pause puis archivée. */
  async function enAttente(
    jours: number,
    sortie: Record<string, unknown> = BROUILLON,
  ): Promise<string> {
    const c = await campagne("pause");
    const id = await job(c, {
      ageHeures: jours * 24,
      retryCount: 1,
      status: "quality_improving",
      sortie,
    });
    await prisma.coverageCampaign.update({ where: { id: c }, data: etatCampagne("archivee") });
    return id;
  }

  async function balayer(): Promise<void> {
    const juge = new Queue("content-quality-improver", { connection });
    await sweepStrandedQualityJobs(juge, REGLAGES);
    await juge.close();
  }

  const VOIES = [
    ["balayage", (_id: string) => balayer()],
    ["worker d'écriture", passerAuWorker],
  ] as const;

  describe.each(VOIES)("par le %s", (_nom, passer) => {
    it.each(AGES)("%i jours : fiche créée, updatedAt gardé, plafond intact", async (jours) => {
      const id = await enAttente(jours);
      const avant = await ligne(id);

      await passer(id);

      const l = await ligne(id);
      expect(l.status).toBe("needs_review");
      expect(l.updatedAt).toEqual(avant.updatedAt);
      expect(await fiches(id)).toMatchObject([{ status: "pending" }]);
      expect(await consommes()).toBe(0);
    });

    it.each(["approved", "rejected"] as const)("fiche %s déjà là : inchangée", async (status) => {
      const id = await enAttente(40);
      const fiche = await prisma.reviewQueue.create({
        data: { jobId: id, status, reviewedBy: null, reviewedAt: new Date(), reviewNotes: "note" },
      });

      await passer(id);

      expect((await ligne(id)).status).toBe("needs_review");
      expect(await fiches(id)).toEqual([fiche]);
    });

    it("sans vrai article : aucune fiche", async () => {
      const id = await enAttente(40, { generationTerminee: true, title: "Titre seul" });

      await passer(id);

      expect((await ligne(id)).status).not.toBe("quality_improving");
      expect(await fiches(id)).toEqual([]);
    });

    it("deux passages de suite : une seule fiche", async () => {
      const id = await enAttente(40);

      await passer(id);
      await queue.obliterate({ force: true });
      await passer(id);

      expect(await fiches(id)).toHaveLength(1);
    });

    it("la fiche ne peut pas être créée : rien n'est écrit à moitié", async () => {
      const id = await enAttente(40);
      const avant = await ligne(id);
      await refuserLaFiche(id);

      await passer(id);

      const l = await ligne(id);
      expect(l.status).toBe("quality_improving");
      expect(l.updatedAt).toEqual(avant.updatedAt);
      expect(await fiches(id)).toEqual([]);
    });
  });

  it("balayage : un article en échec n'arrête pas les autres", async () => {
    const refuse = await enAttente(40);
    const suivant = await enAttente(31);
    await refuserLaFiche(refuse);

    await balayer();

    expect((await ligne(refuse)).status).toBe("quality_improving");
    expect((await ligne(suivant)).status).toBe("needs_review");
    expect(await fiches(suivant)).toHaveLength(1);
  });

  it("tâche du juge, 40 jours, fiche impossible à créer : rien n'est écrit à moitié", async () => {
    const id = await enAttente(40);
    const avant = await ligne(id);
    await refuserLaFiche(id);
    const juge = new Queue("content-quality-improver", { connection });
    await juge.obliterate({ force: true });
    await juge.removeRateLimitKey();
    const events = new QueueEvents("content-quality-improver", { connection });
    await events.waitUntilReady();
    startQualityImproverWorker();

    const tache = await juge.add(
      "improve",
      { contentGenJobId: id, previousScore: 40 },
      { jobId: `quality-${id}-a0`, attempts: 1 },
    );
    await tache.waitUntilFinished(events, 30_000).catch(() => undefined);
    // La tâche a bien tourné : sans cela, « rien n'a changé » ne prouverait rien.
    expect(["completed", "failed"]).toContain(await tache.getState());
    await events.close();
    await stopQualityImproverWorker();
    await juge.close();

    const l = await ligne(id);
    expect(l.status).toBe("quality_improving");
    expect(l.updatedAt).toEqual(avant.updatedAt);
    expect(await fiches(id)).toEqual([]);
  });
});
