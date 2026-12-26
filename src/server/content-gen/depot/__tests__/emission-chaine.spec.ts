/**
 * Lot L6b (conception § 6, tests 3, 25) : l'émission de la tâche `chaine-relecture` par le dépôt.
 * Éteint = le dépôt d'avant, octet pour octet (needs_review + fiche en attente, aucune file).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => {
  const add = vi.fn(async () => ({}));
  const close = vi.fn(async () => undefined);
  const txCreateJob = vi.fn(async (_a: { data: { status: string } }) => ({ id: "job-1" }));
  const txCreateReview = vi.fn(async () => ({}));
  return {
    add,
    close,
    txCreateJob,
    txCreateReview,
    queueCtor: vi.fn(),
    prisma: {
      $transaction: vi.fn(),
      contentGenJob: { findUnique: vi.fn(), update: vi.fn(async () => ({})) },
      reviewQueue: { upsert: vi.fn(async () => ({})) },
      contentQualityVerdict: { create: vi.fn(async () => ({})) },
    },
    consoleAllumee: vi.fn(async () => true),
  };
});

vi.mock("bullmq", () => ({
  Queue: class {
    constructor(...a: unknown[]) {
      m.queueCtor(...a);
    }
    add = m.add;
    close = m.close;
  },
}));
vi.mock("@/lib/prisma", () => ({ prisma: m.prisma }));
vi.mock("@/lib/redis", () => ({ redis: {} }));
vi.mock("@/server/content-gen/config-store", () => ({ readContentGenConfigDirect: vi.fn() }));
vi.mock("../../chaine/branchement/execution-io", () => ({
  reglageConsoleAllume: m.consoleAllumee,
}));

vi.mock("../../quality/dedup-guard", () => ({}));
vi.mock("../../quality/doctrine-check", () => ({
  financementPublicAutoriseAujourdhui: () => true,
}));
vi.mock("../../images/select-hero-image", () => ({ selectHeroImage: vi.fn() }));
vi.mock("../../fact-check/fact-check-claude", () => ({ decisionFactCheckClaude: vi.fn() }));
vi.mock("../../shared/generation-log", () => ({ logStep: vi.fn() }));

import { creerPortsDepot, emettreChaineRelecture } from "../depot-io";
import { SUJET } from "./outils";

const ENV_ALLUME = {
  CONTENT_CHAINE_EDITORIALE: "true",
  CONTENT_CHAINE_ROLE_COLLECTEUR: "true",
  CONTENT_CHAINE_ROLE_REDACTEUR: "true",
  CONTENT_CHAINE_ROLE_EXPERT: "true",
  CONTENT_CHAINE_ROLE_VERIFICATEUR: "true",
  CONTENT_CHAINE_ROLE_EDITEUR: "true",
};
const donnees = {
  cle: "plan365:v1:E01",
  sujet: SUJET,
  sortie: { bodyHtml: "<p>x</p>" },
  scores: { quality: 80, seo: 80, readability: 80, doctrinePassee: true },
  verdictPorte: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  m.consoleAllumee.mockResolvedValue(true);
  m.prisma.$transaction.mockImplementation(async (arg: unknown) =>
    typeof arg === "function"
      ? (arg as (tx: unknown) => Promise<unknown>)({
          $queryRaw: vi.fn(async () => []),
          contentGenJob: { ...m.prisma.contentGenJob, create: m.txCreateJob },
          reviewQueue: { ...m.prisma.reviewQueue, create: m.txCreateReview },
        })
      : arg,
  );
  for (const k of Object.keys(ENV_ALLUME)) delete process.env[k];
  delete process.env["REDIS_URL"];
});

describe("dépôt : chaîne éteinte = comportement d'avant (test 3)", () => {
  it("needs_review + fiche en attente, aucune file, aucune lecture de la console", async () => {
    const ports = creerPortsDepot();
    expect(await ports.creer(donnees)).toBe("cree");
    expect(m.txCreateJob.mock.calls[0]![0].data.status).toBe("needs_review");
    expect(m.txCreateReview).toHaveBeenCalledTimes(1);
    expect(m.queueCtor).not.toHaveBeenCalled();
    expect(m.consoleAllumee).not.toHaveBeenCalled();
  });

  it("finaliser ne fait rien sur un job needs_review", async () => {
    m.prisma.contentGenJob.findUnique.mockResolvedValue({ id: "job-1", status: "needs_review" });
    await creerPortsDepot().finaliser!("plan365:v1:E01");
    expect(m.queueCtor).not.toHaveBeenCalled();
  });
});

describe("dépôt : chaîne allumée (test 25)", () => {
  beforeEach(() => {
    Object.assign(process.env, ENV_ALLUME);
    process.env["REDIS_URL"] = "redis://x:6379";
  });

  it("le job naît running_qa SANS fiche de relecture", async () => {
    await creerPortsDepot().creer(donnees);
    expect(m.txCreateJob.mock.calls[0]![0].data.status).toBe("running_qa");
    expect(m.txCreateReview).not.toHaveBeenCalled();
  });

  it("console éteinte : comme chaîne éteinte", async () => {
    m.consoleAllumee.mockResolvedValue(false);
    await creerPortsDepot().creer(donnees);
    expect(m.txCreateJob.mock.calls[0]![0].data.status).toBe("needs_review");
    expect(m.txCreateReview).toHaveBeenCalledTimes(1);
  });

  it("un rôle éteint : comme chaîne éteinte", async () => {
    process.env["CONTENT_CHAINE_ROLE_EDITEUR"] = "false";
    await creerPortsDepot().creer(donnees);
    expect(m.txCreateJob.mock.calls[0]![0].data.status).toBe("needs_review");
  });

  it("la tâche part UNE fois, avec le seul identifiant et un jobId fixe, après la création", async () => {
    m.prisma.contentGenJob.findUnique.mockResolvedValue({ id: "job-1", status: "running_qa" });
    const ports = creerPortsDepot();
    await ports.creer(donnees);
    expect(m.add).not.toHaveBeenCalled(); // jamais avant la couverture
    await ports.finaliser!("plan365:v1:E01");
    expect(m.add).toHaveBeenCalledTimes(1);
    expect(m.add).toHaveBeenCalledWith(
      "chaine-relecture",
      { contentGenJobId: "job-1" },
      { jobId: "chaine-relecture-job-1" },
    );
    expect(m.close).toHaveBeenCalled();
  });

  it("émission impossible (Redis absent ou en panne) : repli en relecture humaine, jamais caché en running_qa", async () => {
    m.prisma.contentGenJob.findUnique.mockResolvedValue({
      id: "job-1",
      status: "running_qa",
      createdBy: "depot-manuel",
    });
    delete process.env["REDIS_URL"];
    await creerPortsDepot().finaliser!("plan365:v1:E01");
    expect(m.prisma.contentGenJob.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: "needs_review" }) }),
    );
    expect(m.prisma.reviewQueue.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { jobId: "job-1" }, update: {} }),
    );
  });

  it("emettreChaineRelecture rend false si la file refuse", async () => {
    m.add.mockRejectedValueOnce(new Error("redis"));
    expect(await emettreChaineRelecture("job-1", { REDIS_URL: "redis://x" })).toBe(false);
    expect(m.close).toHaveBeenCalled();
  });
});
