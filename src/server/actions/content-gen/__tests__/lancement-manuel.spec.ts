/**
 * Lancements manuels (« Générer… », « Tester », génération ad hoc, article du baromètre) :
 * refus honnêtes, anti-doublon, et jamais de travail oublié quand la file ne répond pas.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { createMock, findMock, updateManyMock, addMock, removeMock, closeMock, killMock } =
  vi.hoisted(() => ({
    createMock: vi.fn(),
    findMock: vi.fn(),
    updateManyMock: vi.fn(),
    addMock: vi.fn(),
    removeMock: vi.fn(),
    closeMock: vi.fn(),
    killMock: vi.fn(),
  }));

vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenJob: {
      create: (a: unknown) => createMock(a),
      findUnique: (a: unknown) => findMock(a),
      updateMany: (a: unknown) => updateManyMock(a),
    },
  },
}));
vi.mock("bullmq", () => ({
  Queue: class {
    on = () => this;
    add = (...a: unknown[]) => addMock(...a);
    remove = (...a: unknown[]) => removeMock(...a);
    close = () => closeMock();
  },
}));
vi.mock("@/server/content-gen/config-store", () => ({
  readKillSwitchFailSafe: () => killMock(),
}));
vi.mock("../_auth", () => ({
  requireAdmin: async () => ({ userId: "u1", role: "admin" }),
  requireAdminWriteRateLimited: async () => ({ userId: "u1", role: "admin" }),
}));

import { dispatchAdHocJob } from "../adhoc";
import { enqueueDirectGen } from "../enqueue";

const SANS_REDIS = "La file de generation est injoignable. Rien n'a ete lance.";
const COUPE_CIRCUIT =
  "Le coupe-circuit est actif : aucune generation ne peut partir. Rien n'a ete lance.";
const ECHEC_ENVOI = "La generation n'a pas pu etre envoyee. Reessayez dans une minute.";

/** Les messages sont en français correct (accents) ; la fiche les cite sans accents. */
const sansAccent = (s: string): string => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** Faux stockage : clé unique, comme la colonne `idempotencyKey`. */
function installerBase(): { lignes: Map<string, Record<string, unknown>> } {
  const lignes = new Map<string, Record<string, unknown>>();
  let n = 0;
  createMock.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => {
    const cle = String(data["idempotencyKey"]);
    if (lignes.has(cle)) throw Object.assign(new Error("unique"), { code: "P2002" });
    const ligne = { id: `job${++n}`, status: "queued", errorMessage: null, ...data };
    lignes.set(cle, ligne);
    return ligne;
  });
  findMock.mockImplementation(async ({ where }: { where: { idempotencyKey: string } }) => {
    return lignes.get(where.idempotencyKey) ?? null;
  });
  updateManyMock.mockImplementation(
    async ({ where, data }: { where: { id: string; status: string }; data: object }) => {
      for (const l of lignes.values()) {
        if (l["id"] === where.id && l["status"] === where.status) {
          Object.assign(l, data);
          return { count: 1 };
        }
      }
      return { count: 0 };
    },
  );
  return { lignes };
}

const ENQ = {
  contentType: "blog_from_title",
  targetSearchIntent: "informational",
  title: "Réduire vos délais de paiement clients grâce à l’automatisation",
} as const;
const ADHOC = {
  contentType: "blog_from_title",
  title: "Réduire vos délais de paiement clients grâce à l’automatisation",
} as const;

describe("blog_from_title : H1 imposé hors 45-70 caractères", () => {
  it.each([
    ["enqueueDirectGen", () => enqueueDirectGen({ ...ENQ, title: "Sujet" })],
    ["dispatchAdHocJob", () => dispatchAdHocJob({ ...ADHOC, title: "Sujet" })],
  ] as const)("%s refuse dès la mise en file", async (_nom, lancer) => {
    const r = await lancer();
    expect(r.ok).toBe(false);
    expect(!r.ok && r.message).toMatch(/45 à 70/);
    expect(createMock).not.toHaveBeenCalled();
    expect(addMock).not.toHaveBeenCalled();
  });
});

describe("lancements manuels", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-18T10:00:10Z"));
    process.env["REDIS_URL"] = "redis://redis.example:6379";
    killMock.mockResolvedValue({ active: false });
    addMock.mockResolvedValue(undefined);
    removeMock.mockResolvedValue(1);
    closeMock.mockResolvedValue(undefined);
    installerBase();
  });

  describe.each([
    ["enqueueDirectGen", () => enqueueDirectGen(ENQ)],
    ["dispatchAdHocJob", () => dispatchAdHocJob(ADHOC)],
  ] as const)("%s", (_nom, lancer) => {
    it("sans Redis : refuse avant toute création", async () => {
      delete process.env["REDIS_URL"];
      const r = await lancer();
      expect(r.ok).toBe(false);
      expect(!r.ok && sansAccent(r.message)).toBe(SANS_REDIS);
      expect(createMock).not.toHaveBeenCalled();
      expect(addMock).not.toHaveBeenCalled();
    });

    it("Redis factice (stub.invalid) : refuse avant toute création", async () => {
      process.env["REDIS_URL"] = "redis://stub.invalid:6379";
      const r = await lancer();
      expect(r.ok).toBe(false);
      expect(createMock).not.toHaveBeenCalled();
    });

    it("coupe-circuit actif : refuse avant toute création", async () => {
      killMock.mockResolvedValue({ active: true, reason: "x" });
      const r = await lancer();
      expect(r.ok).toBe(false);
      expect(!r.ok && sansAccent(r.message)).toBe(COUPE_CIRCUIT);
      expect(createMock).not.toHaveBeenCalled();
      expect(addMock).not.toHaveBeenCalled();
    });

    it("deux appels identiques dans la même minute : un seul envoi", async () => {
      const a = await lancer();
      const b = await lancer();
      expect(a).toMatchObject({ ok: true, dejaLance: false });
      expect(b).toMatchObject({ ok: true, dejaLance: true });
      expect(a.ok && b.ok && a.jobId === b.jobId).toBe(true);
      expect(addMock).toHaveBeenCalledTimes(1);
    });

    it("P2002 à la création : renvoie le job existant sans nouvel envoi", async () => {
      const existant = { id: "existant", status: "queued", errorMessage: null };
      findMock.mockResolvedValueOnce(null).mockResolvedValueOnce(existant);
      createMock.mockRejectedValueOnce(Object.assign(new Error("unique"), { code: "P2002" }));
      const r = await lancer();
      expect(r).toEqual({ ok: true, jobId: "existant", dejaLance: true });
      expect(addMock).not.toHaveBeenCalled();
    });

    it("envoi en erreur : job annulé (pas « failed »), retrait tenté, refus renvoyé", async () => {
      addMock.mockRejectedValueOnce(new Error("ETIMEDOUT"));
      const r = await lancer();
      expect(r.ok).toBe(false);
      expect(!r.ok && sansAccent(r.message)).toBe(ECHEC_ENVOI);
      expect(updateManyMock).toHaveBeenCalledWith({
        where: { id: "job1", status: "queued" },
        data: expect.objectContaining({
          status: "cancelled",
          errorMessage: "File injoignable au lancement",
        }),
      });
      expect(removeMock).toHaveBeenCalledWith("gen-job1");
    });

    it("clé retrouvée sur un job annulé au lancement : même refus, pas de nouvel envoi", async () => {
      addMock.mockRejectedValueOnce(new Error("ETIMEDOUT"));
      await lancer();
      addMock.mockClear();
      const r = await lancer();
      expect(r.ok).toBe(false);
      expect(!r.ok && sansAccent(r.message)).toBe(ECHEC_ENVOI);
      expect(addMock).not.toHaveBeenCalled();
    });
  });

  it("deux gabarits différents : deux jobs, deux envois", async () => {
    const a = await enqueueDirectGen({ ...ENQ, templateId: "gabarit-a" });
    const b = await enqueueDirectGen({ ...ENQ, templateId: "gabarit-b" });
    expect(a.ok && b.ok && a.jobId !== b.jobId).toBe(true);
    expect(addMock).toHaveBeenCalledTimes(2);
  });

  it("deux départements différents : deux jobs", async () => {
    await enqueueDirectGen({ ...ENQ, anchorDepartementCode: "69" });
    await enqueueDirectGen({ ...ENQ, anchorDepartementCode: "75" });
    expect(addMock).toHaveBeenCalledTimes(2);
  });

  it("ad hoc : une autre campagne, ville ou intention donne un autre job", async () => {
    await dispatchAdHocJob(ADHOC);
    await dispatchAdHocJob({ ...ADHOC, anchorVilleSlug: "lyon" });
    await dispatchAdHocJob({ ...ADHOC, searchIntent: "local" });
    await dispatchAdHocJob({ ...ADHOC, campaignId: "c123456789012345678901234" });
    expect(addMock).toHaveBeenCalledTimes(4);
  });
});
