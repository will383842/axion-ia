/**
 * V2-24 : le cron du réseau apporteurs est POSÉ, et sa tâche va au bon balayage.
 * Sans l'aiguillage, le worker la traiterait comme un balayage de l'outbox, sans erreur.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  ajouts: [] as Array<{ file: string; nom: string; data: unknown; opts: Record<string, unknown> }>,
  processeur: null as null | ((job: { data: unknown }) => Promise<void>),
  reseau: vi.fn(),
  declarations: vi.fn(async () => ({ envoyes: 0, anomalies: 0, enAttente: 0, arret: null })),
  indicateurs: vi.fn(async () => ({ envoyes: 0, anomalies: 0, arret: null })),
  dementis: vi.fn(async () => ({ envoyes: 0, expires: 0, anomalies: 0, arret: null })),
  abstentions: vi.fn(async () => ({ envoyes: 0, ecartees: 0, arret: null })),
  historique: vi.fn(async () => ({ ecrites: 0, arret: null })),
  dossiers: vi.fn(),
  outbox: vi.fn(),
}));

vi.mock("bullmq", () => {
  class Queue {
    constructor(private readonly nom: string) {}
    async add(nom: string, data: unknown, opts: Record<string, unknown>) {
      d.ajouts.push({ file: this.nom, nom, data, opts });
    }
    async getRepeatableJobs() {
      return [];
    }
    async removeRepeatableByKey() {}
    async removeRepeatable() {
      return true;
    }
    async upsertJobScheduler() {}
    async getJobSchedulers() {
      return [];
    }
    async removeJobScheduler() {}
  }
  class Worker {
    constructor(_nom: string, processeur: (job: { data: unknown }) => Promise<void>) {
      d.processeur = processeur;
    }
    on(): this {
      return this;
    }
  }
  return { Queue, Worker };
});
vi.mock("@/server/queue/connection", () => ({
  getBullConnection: () => ({}),
  isBullmqDisabled: () => false,
}));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { crmSyncOutbox: { findMany: d.outbox } } }));
vi.mock("@/server/crm-sync/reseau-apporteur", () => ({ balayerReseauApporteurs: d.reseau }));
vi.mock("@/server/crm-sync/reseau-declaration", () => ({
  balayerDeclarationsReseau: d.declarations,
}));
vi.mock("@/server/crm-sync/reseau-indicateurs", () => ({
  balayerIndicateursReseau: d.indicateurs,
}));
vi.mock("@/server/crm-sync/reseau-dementi", () => ({ balayerDementisReseau: d.dementis }));
vi.mock("@/server/crm-sync/reseau-abstention", () => ({
  balayerAbstentionsReseau: d.abstentions,
}));
vi.mock("@/server/crm-sync/reseau-historique", () => ({
  balayerHistoriqueReseau: d.historique,
}));
vi.mock("@/server/crm-sync/dossier-client", () => ({ balayerDossiersClients: d.dossiers }));

import { bootRepeatableJobs } from "@/server/queue/queues";
import { startCrmSyncWorker } from "@/server/queue/workers/crm-sync-worker";

beforeEach(() => {
  vi.stubEnv("CRM_SYNC_ENABLED", "true");
  vi.stubEnv("REDIS_URL", "redis://localhost:6379");
});

describe("tâche « reseau » de la file crm-sync", () => {
  it("bootRepeatableJobs pose le cron", async () => {
    await bootRepeatableJobs();
    expect(d.ajouts).toContainEqual({
      file: "crm-sync",
      nom: "reseau",
      data: { type: "reseau" },
      opts: { repeat: { pattern: "7-59/15 * * * *" }, jobId: "crm-sync-reseau-cron" },
    });
  });

  it("le worker appelle le balayage du réseau, et pas le balayage par défaut", async () => {
    d.reseau.mockResolvedValue({ envoyes: 0, anomalies: 0, arret: null });
    startCrmSyncWorker();
    await d.processeur!({ data: { type: "reseau" } });
    expect(d.reseau).toHaveBeenCalledTimes(1);
    expect(d.reseau).toHaveBeenCalledWith(expect.any(Date));
    // Les déclarations passent APRÈS la photo et les suspensions.
    expect(d.declarations).toHaveBeenCalledTimes(1);
    expect(d.declarations.mock.invocationCallOrder[0]!).toBeGreaterThan(
      d.reseau.mock.invocationCallOrder[0]!,
    );
    // Puis les indicateurs.
    expect(d.indicateurs).toHaveBeenCalledTimes(1);
    expect(d.indicateurs.mock.invocationCallOrder[0]!).toBeGreaterThan(
      d.declarations.mock.invocationCallOrder[0]!,
    );
    // Puis les démentis.
    expect(d.dementis).toHaveBeenCalledTimes(1);
    expect(d.dementis.mock.invocationCallOrder[0]!).toBeGreaterThan(
      d.indicateurs.mock.invocationCallOrder[0]!,
    );
    // Puis la liste « ne pas démarcher ».
    expect(d.abstentions).toHaveBeenCalledTimes(1);
    expect(d.abstentions.mock.invocationCallOrder[0]!).toBeGreaterThan(
      d.dementis.mock.invocationCallOrder[0]!,
    );
    // L'historique passe en dernier.
    expect(d.historique).toHaveBeenCalledTimes(1);
    expect(d.historique.mock.invocationCallOrder[0]!).toBeGreaterThan(
      d.abstentions.mock.invocationCallOrder[0]!,
    );
    expect(d.outbox).not.toHaveBeenCalled();
    expect(d.dossiers).not.toHaveBeenCalled();
  });

  it("le journal des déclarations s'écrit aussi quand tout est en attente", async () => {
    d.reseau.mockResolvedValue({ envoyes: 0, anomalies: 0, arret: null });
    d.declarations.mockResolvedValueOnce({ envoyes: 0, anomalies: 0, enAttente: 3, arret: null });
    const journal = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    startCrmSyncWorker();
    await d.processeur!({ data: { type: "reseau" } });
    expect(journal).toHaveBeenCalledWith(expect.stringContaining("3 en attente"));
    journal.mockRestore();
  });
});
