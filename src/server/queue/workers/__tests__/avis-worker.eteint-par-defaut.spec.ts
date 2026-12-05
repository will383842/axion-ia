/**
 * Chantier « Avis » (L8, branchement) — INVARIANT : interrupteurs éteints (état par défaut, clé
 * absente) ⇒ le passage du worker ne crée AUCUNE ligne, n'en modifie AUCUNE, et n'enfile AUCUN
 * e-mail. Même chose pour une base illisible et pour la base de build (`stub.invalid`).
 * Vérifie aussi le câblage : file `avis`, tâche répétable quotidienne, worker démarré.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ecritures = vi.fn();
const enqueueEmail = vi.fn();
const findManyReglages = vi.fn();
let processeur: ((job: unknown) => Promise<void>) | null = null;

// Toute écriture ou tout accès à une autre table que `siteSetting.findMany` est enregistré.
vi.mock("@/lib/prisma", () => {
  const modele = (nom: string) =>
    new Proxy(
      {},
      {
        get:
          (_c, op: string) =>
          async (...a: unknown[]) => {
            ecritures(nom, op, a);
            return op === "count" ? 0 : [];
          },
      },
    );
  return {
    prisma: new Proxy(
      { siteSetting: { findMany: (a: unknown) => findManyReglages(a) } },
      {
        get: (t, nom: string) => (nom in t ? (t as Record<string, unknown>)[nom] : modele(nom)),
      },
    ),
  };
});
vi.mock("@/server/queue/queues", () => ({ enqueueEmail }));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("bullmq", () => ({
  Worker: class {
    constructor(_nom: string, fn: (job: unknown) => Promise<void>) {
      processeur = fn;
    }
    on() {}
  },
}));

const job = { id: "avis-invitations-cron", data: { tache: "avis-invitations" } };

describe("avis-worker — éteint par défaut", () => {
  beforeEach(() => {
    vi.resetModules();
    ecritures.mockReset();
    enqueueEmail.mockReset();
    findManyReglages.mockReset();
    processeur = null;
    process.env.REDIS_URL = "redis://localhost:6379";
    delete process.env.DATABASE_URL;
  });

  async function passer() {
    const { startAvisWorker } = await import("../avis-worker");
    startAvisWorker();
    expect(processeur).not.toBeNull();
    await processeur!(job);
  }

  it("clé absente : aucune écriture, aucun e-mail", async () => {
    findManyReglages.mockResolvedValue([]);
    await passer();
    expect(ecritures).not.toHaveBeenCalled();
    expect(enqueueEmail).not.toHaveBeenCalled();
  });

  it("interrupteur à true mais SANS date `depuis` : éteint", async () => {
    findManyReglages.mockResolvedValue([
      { key: "avis.demandes.clients.actif", value: true },
      { key: "avis.demandes.collaborateurs.actif", value: true },
    ]);
    await passer();
    expect(ecritures).not.toHaveBeenCalled();
    expect(enqueueEmail).not.toHaveBeenCalled();
  });

  it("base illisible : éteint, aucune exception, aucun envoi", async () => {
    findManyReglages.mockRejectedValue(new Error("base injoignable"));
    await passer();
    expect(ecritures).not.toHaveBeenCalled();
    expect(enqueueEmail).not.toHaveBeenCalled();
  });

  it("base de build (stub.invalid) : la base n'est même pas lue", async () => {
    process.env.DATABASE_URL = "postgresql://stub:stub@stub.invalid:5432/stub";
    await passer();
    expect(findManyReglages).not.toHaveBeenCalled();
    expect(ecritures).not.toHaveBeenCalled();
    expect(enqueueEmail).not.toHaveBeenCalled();
  });
});

describe("avis — câblage (queues.ts, worker.ts)", () => {
  const lire = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

  it("la file est nulle sous BULLMQ_DISABLED (même `connection` que les autres files)", () => {
    const q = lire("src/server/queue/queues.ts");
    expect(q).toMatch(/export const avisQueue:[^=]*=\s*connection\s*\?\s*new Queue<AvisJobData>\(/);
  });

  it("tâche répétable quotidienne de 9 h, heure de Paris, purge exhaustive d'abord", () => {
    const q = lire("src/server/queue/queues.ts");
    expect(q).toContain('PATTERN_BALAYAGE_AVIS = "0 9 * * *"');
    expect(q).toMatch(
      /if \(avisQueue\) \{\s*for \(const existing of await avisQueue\.getRepeatableJobs\(\)\)/,
    );
    expect(q).toContain('tz: "Europe/Paris"');
  });

  it("le worker `avis` est démarré par worker.ts", () => {
    expect(lire("src/server/queue/worker.ts")).toContain("startAvisWorker(),");
  });
});
