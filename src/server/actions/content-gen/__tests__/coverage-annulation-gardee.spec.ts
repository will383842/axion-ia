// @vitest-environment node
/**
 * `cancelCampaign` : l'annulation ne repose pas sur une lecture périmée.
 *
 * - un job publié (ou parti ailleurs) entre la lecture et l'écriture n'est jamais écrasé ;
 * - une campagne déjà terminée ou archivée n'est pas repassée en `cancelled` : refus rendu, sans
 *   lever d'erreur, rien n'est touché ;
 * - le compteur rendu est le nombre RÉELLEMENT annulé.
 *
 * Fausse base : `updateMany` applique ses conditions comme la vraie.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const etat = {
    campagne: null as null | { id: string; status: string; archivedAt: Date | null },
    jobs: [] as Array<{ id: string; status: string }>,
    apresLecture: undefined as undefined | (() => void),
  };
  const dans = (cond: unknown, v: string) =>
    cond === undefined
      ? true
      : typeof cond === "string"
        ? cond === v
        : ((cond as { in?: string[] }).in ?? []).includes(v);
  const campaignUpdateMany = vi.fn(
    async (a: { where: { id: string; status?: unknown }; data: Record<string, unknown> }) => {
      const c = etat.campagne;
      const ok = !!c && c.id === a.where.id && dans(a.where.status, c.status);
      if (ok) Object.assign(c!, a.data);
      return { count: ok ? 1 : 0 };
    },
  );
  const campaignUpdate = vi.fn(async (a: { data: Record<string, unknown> }) => {
    if (etat.campagne) Object.assign(etat.campagne, a.data);
    return {};
  });
  const jobFindMany = vi.fn(async (a: { where: { status?: unknown } }) => {
    const vus = etat.jobs.filter((j) => dans(a.where.status, j.status)).map((j) => ({ id: j.id }));
    etat.apresLecture?.();
    return vus;
  });
  const jobUpdateMany = vi.fn(
    async (a: {
      where: { id?: { in: string[] }; status?: unknown };
      data: Record<string, unknown>;
    }) => {
      let n = 0;
      for (const j of etat.jobs) {
        if (a.where.id && !a.where.id.in.includes(j.id)) continue;
        if (!dans(a.where.status, j.status)) continue;
        Object.assign(j, a.data);
        n++;
      }
      return { count: n };
    },
  );
  const logActivity = vi.fn(async () => undefined);
  const ficheUpdateMany = vi.fn(async (_a: unknown) => ({ count: 1 }));
  const getJob = vi.fn(async (_id: string) => null);
  return {
    getJob,
    ficheUpdateMany,
    etat,
    campaignUpdateMany,
    campaignUpdate,
    jobFindMany,
    jobUpdateMany,
    logActivity,
  };
});

const libererSujets = vi.hoisted(() => vi.fn());
vi.mock("@/server/content-gen/porte-qualite-contexte-reel-io", () => ({
  libererIntentionsDeJobsEcartes: libererSujets,
}));
vi.mock("@/auth", () => ({
  auth: async () => ({ user: { id: "u1", email: "admin@exemple.test", role: "admin" } }),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    coverageCampaign: {
      findUnique: async () => (h.etat.campagne ? { ...h.etat.campagne } : null),
      update: h.campaignUpdate,
      updateMany: h.campaignUpdateMany,
    },
    contentGenJob: { findMany: h.jobFindMany, updateMany: h.jobUpdateMany },
    reviewQueue: { updateMany: h.ficheUpdateMany },
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("bullmq", () => ({
  Queue: vi.fn().mockImplementation(() => ({
    getJob: h.getJob,
    add: vi.fn(),
    removeRepeatable: vi.fn(),
  })),
}));
vi.mock("@/server/content-gen/shared/activity-log", () => ({ logActivity: h.logActivity }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({
    allowed: true,
    count: 1,
    remaining: 59,
    resetAt: Date.now() + 60_000,
  })),
}));

import { cancelCampaign } from "../coverage";

const ID = "3f0e2a10-6c4b-4d2e-9f51-0b7a1c8d4e62";
const statutJob = (id: string) => h.etat.jobs.find((j) => j.id === id)?.status;

beforeEach(() => {
  vi.clearAllMocks();
  process.env.REDIS_URL = "redis://test.invalid:6379";
  h.etat.campagne = { id: ID, status: "running", archivedAt: null };
  h.etat.apresLecture = undefined;
  h.etat.jobs = [
    { id: "j-queued", status: "queued" },
    { id: "j-running", status: "running" },
    { id: "j-review", status: "needs_review" },
    { id: "j-published", status: "published" },
  ];
});

describe("cancelCampaign — écritures gardées", () => {
  it("cas normal (running_only) : campagne annulée, jobs en cours annulés, compteur exact", async () => {
    const r = await cancelCampaign(ID, "running_only");
    expect(h.etat.campagne!.status).toBe("cancelled");
    expect(statutJob("j-queued")).toBe("cancelled");
    expect(statutJob("j-running")).toBe("cancelled");
    expect(statutJob("j-review")).toBe("needs_review");
    expect(r.cancelledJobs).toBe(2);
    expect(r.campaignId).toBe(ID);
    expect(r.mode).toBe("running_only");
  });

  it("job publié entre la lecture et l'écriture (mode all) : inchangé, compté pour ce qu'il est", async () => {
    // Lu `needs_review` (annulable en mode `all`), publié avant l'écriture.
    h.etat.apresLecture = () => {
      h.etat.jobs.find((j) => j.id === "j-review")!.status = "published";
    };
    const r = await cancelCampaign(ID, "all");
    expect(statutJob("j-review")).toBe("published");
    expect(r.cancelledJobs).toBe(2); // j-queued + j-running, pas le publié
    const arg = h.jobUpdateMany.mock.calls[0]?.[0] as { where: { status?: { in: string[] } } };
    expect(arg.where.status?.in).toEqual(
      expect.arrayContaining(["queued", "running", "needs_review"]),
    );
    expect(arg.where.status?.in).not.toContain("published");
  });

  it("les fiches `needs_edits` des jobs annulés reviennent à la relecture (et seulement elles)", async () => {
    await cancelCampaign(ID, "running_only");
    expect(h.ficheUpdateMany).toHaveBeenCalledTimes(1);
    expect(h.ficheUpdateMany).toHaveBeenCalledWith({
      where: {
        status: "needs_edits",
        job: { id: { in: ["j-queued", "j-running"] }, status: "cancelled" },
      },
      data: { status: "pending", reviewedBy: null, reviewedAt: null },
    });
  });

  it("les sujets réservés par les jobs réellement annulés sont rendus (pas ceux publiés)", async () => {
    h.etat.apresLecture = () => {
      h.etat.apresLecture = undefined;
      h.etat.jobs.find((j) => j.id === "j-review")!.status = "published";
    };
    await cancelCampaign(ID, "all");
    expect(libererSujets).toHaveBeenCalledWith(["j-queued", "j-running"]);
  });

  it("relecture des jobs annulés en panne : l'annulation va au bout (purge et journal)", async () => {
    const avertir = vi.spyOn(console, "warn").mockImplementation(() => {});
    const lecture = h.jobFindMany.getMockImplementation()!;
    h.jobFindMany
      .mockImplementationOnce(lecture)
      .mockImplementationOnce(async () => Promise.reject(new Error("base coupée")));
    const r = await cancelCampaign(ID, "running_only");
    expect(r.cancelledJobs).toBe(2);
    expect(libererSujets).not.toHaveBeenCalled();
    expect(h.getJob).toHaveBeenCalledWith("gen-j-queued");
    expect(h.getJob).toHaveBeenCalledWith("gen-j-running");
    expect(h.logActivity).toHaveBeenCalledTimes(1);
    expect(avertir).toHaveBeenCalledWith(
      expect.stringContaining("content_gen.liberation_apres_annulation_campagne_echouee"),
    );
    avertir.mockRestore();
  });

  it("aucun job réellement annulé : aucune fiche touchée", async () => {
    h.jobUpdateMany.mockImplementationOnce(async () => ({ count: 0 }));
    await cancelCampaign(ID, "running_only");
    expect(h.ficheUpdateMany).not.toHaveBeenCalled();
  });

  it.each(["completed", "failed", "cancelled"])(
    "campagne déjà %s : refus rendu, rien n'est écrit, aucune erreur",
    async (statut) => {
      h.etat.campagne!.status = statut;
      const r = (await cancelCampaign(ID, "all")) as unknown as { ok?: boolean; message?: string };
      expect(r.ok).toBe(false);
      expect(typeof r.message).toBe("string");
      expect(h.etat.campagne!.status).toBe(statut);
      expect(statutJob("j-queued")).toBe("queued");
      expect(statutJob("j-review")).toBe("needs_review");
      expect(h.logActivity).not.toHaveBeenCalled();
    },
  );

  it("campagne archivée (archivedAt) : refus rendu, statut inchangé", async () => {
    h.etat.campagne = { id: ID, status: "running", archivedAt: new Date() };
    const r = (await cancelCampaign(ID, "running_only")) as unknown as { ok?: boolean };
    expect(r.ok).toBe(false);
    expect(h.etat.campagne.status).toBe("running");
    expect(statutJob("j-queued")).toBe("queued");
  });

  it("campagne terminée entre la lecture et l'écriture : refus, jobs intacts", async () => {
    h.campaignUpdateMany.mockImplementationOnce(async () => ({ count: 0 }));
    const r = (await cancelCampaign(ID, "all")) as unknown as { ok?: boolean };
    expect(r.ok).toBe(false);
    expect(statutJob("j-queued")).toBe("queued");
    expect(h.jobUpdateMany).not.toHaveBeenCalled();
  });

  it("campagne introuvable : refus rendu, sans erreur", async () => {
    h.etat.campagne = null;
    const r = (await cancelCampaign(ID, "all")) as unknown as { ok?: boolean };
    expect(r.ok).toBe(false);
  });
});
