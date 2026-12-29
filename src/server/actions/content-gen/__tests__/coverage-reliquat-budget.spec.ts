/**
 * Une campagne finie par sa date garde en file les articles en attente de budget. L'archiver ou la
 * supprimer les abandonne : ils ne doivent pas dépenser ensuite pour elle.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  statut: "completed",
  etatEntree: "delayed",
  jobs: [] as Array<{ id: string; campaignId: string; status: string; errorMessage?: string }>,
  retires: [] as string[],
}));

vi.mock("@/auth", () => ({ auth: vi.fn() }));
vi.mock("../_auth", () => ({
  requireAdmin: vi.fn(async () => ({ userId: "a", email: "a@example.test", role: "admin" })),
}));
vi.mock("@/lib/prisma", () => {
  type Ou = { campaignId?: string; status?: string; id?: { in: string[] } };
  const vises = (where: Ou) =>
    h.jobs.filter(
      (j) =>
        (!where.campaignId || j.campaignId === where.campaignId) &&
        (!where.status || j.status === where.status) &&
        (!where.id || where.id.in.includes(j.id)),
    );
  return {
    prisma: {
      coverageCampaign: {
        findUnique: async () => ({ status: h.statut, recurringSchedule: null }),
        update: async () => ({}),
        // Archivage : écriture gardée sur le statut (`in` ou `notIn`).
        updateMany: async (a: {
          where: { status: { in?: string[]; notIn?: string[] } };
          data: { status?: string };
        }) => {
          const { in: dans, notIn } = a.where.status;
          if (dans ? !dans.includes(h.statut) : notIn?.includes(h.statut)) return { count: 0 };
          if (a.data.status) h.statut = a.data.status;
          return { count: 1 };
        },
        delete: async () => ({}),
      },
      contentGenJob: {
        findMany: async (a: { where: Ou }) => vises(a.where).map((j) => ({ id: j.id })),
        updateMany: async (a: { where: Ou; data: object }) => {
          const lignes = vises(a.where);
          for (const j of lignes) Object.assign(j, a.data);
          return { count: lignes.length };
        },
      },
      $transaction: (ops: Promise<unknown>[]) => Promise.all(ops),
      // Motif de pause, posé en SQL (vérifié contre une vraie base en intégration).
      $executeRaw: async () => 0,
    },
  };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ headers: vi.fn() }));
vi.mock("bullmq", () => ({
  Queue: vi.fn().mockImplementation(() => ({
    getJob: async (id: string) => ({
      getState: async () => h.etatEntree,
      remove: async () => void h.retires.push(id),
    }),
  })),
}));
vi.mock("@/server/content-gen/shared/activity-log", () => ({
  logActivity: vi.fn(async () => undefined),
}));
vi.mock("@/server/content-gen/quality/demande-humaine-io", () => ({
  rendreFichesDesJobsAnnules: vi.fn(async () => undefined),
}));

import { motifAnnulationHumain } from "@/server/content-gen/quality/demande-humaine";
import { archiveCampaign, deleteCampaignPermanently } from "../coverage";

const ID = "3f0e2a10-6c4b-4d2e-9f51-0b7a1c8d4e62";

beforeEach(() => {
  process.env.REDIS_URL = "redis://test.invalid:6379";
  h.statut = "completed";
  h.etatEntree = "delayed";
  h.retires.length = 0;
  h.jobs = [
    { id: "j1", campaignId: ID, status: "queued" },
    { id: "j2", campaignId: ID, status: "published" },
    { id: "j3", campaignId: "autre", status: "queued" },
  ];
});

describe.each([
  ["archivage", () => archiveCampaign(ID)],
  ["suppression", () => deleteCampaignPermanently(ID)],
])("%s d'une campagne", (nom, agir) => {
  it("terminée : ses articles en file sont annulés et retirés, pas ceux des autres", async () => {
    await agir();
    expect(h.jobs.find((j) => j.id === "j1")!.status).toBe("cancelled");
    expect(h.jobs.find((j) => j.id === "j2")!.status).toBe("published");
    expect(h.jobs.find((j) => j.id === "j3")!.status).toBe("queued");
    expect(h.retires).toEqual(["gen-j1"]);
  });

  it("le motif écrit compte comme une annulation humaine (relecture exigée à la relance)", async () => {
    await agir();
    const motif = h.jobs.find((j) => j.id === "j1")!.errorMessage;
    expect(motif).toBe(`Campagne ${ID} : ${nom}`);
    expect(motifAnnulationHumain(motif)).toBe(true);
  });

  it("entrée active : elle n'est pas retirée", async () => {
    h.etatEntree = "active";
    await agir();
    expect(h.retires).toEqual([]);
  });
});

describe("campagne encore active", () => {
  it("suppression : les articles en file sont annulés et leur entrée retirée", async () => {
    h.statut = "running";
    await deleteCampaignPermanently(ID);
    expect(h.jobs.find((j) => j.id === "j1")!.status).toBe("cancelled");
    expect(h.retires).toEqual(["gen-j1"]);
  });

  it("archivage : pause, entrée retirée, article toujours en file", async () => {
    h.statut = "running";
    await archiveCampaign(ID);
    expect(h.statut).toBe("paused");
    expect(h.jobs.find((j) => j.id === "j1")!.status).toBe("queued");
    expect(h.retires).toEqual(["gen-j1"]);
  });
});
