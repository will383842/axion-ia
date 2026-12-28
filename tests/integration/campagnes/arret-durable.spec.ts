/**
 * UNE CAMPAGNE ARRÊTÉE NE REPART PAS, contre un VRAI Postgres migré et un VRAI Redis
 * (`pnpm test:integration tests/integration/campagnes`). En pause, archivée ou annulée : ni le
 * balayage des jobs figés, ni la reprise des échecs ne remettent ses articles dans la file, et le
 * worker n'écrit rien. La reprise d'une pause les fait repartir, une seule fois.
 *
 * Aucune clé, aucun appel payant. Sans `DATABASE_URL` ni `REDIS_URL`, ce fichier ÉCHOUE.
 */

import { Queue, QueueEvents } from "bullmq";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import {
  DEFAULT_RECOVERY_SETTINGS,
  drainFailedJobs,
  sweepStuckJobs,
} from "@/server/content-gen/recovery/backlog-recovery";
import { startContentGenWorker } from "@/server/queue/workers/content-gen-worker";

// La session n'est pas jouée ici : `next-auth` ne se charge pas hors de Next.
vi.mock("@/auth", () => ({ auth: async () => null }));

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
  extra: { status?: "queued" | "failed"; retryCount?: number; ageHeures?: number } = {},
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
