/**
 * Une campagne finie par sa date garde en file les articles en attente de budget. L'archiver ou la
 * supprimer les abandonne : ils ne doivent pas dépenser ensuite pour elle.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  statut: "completed",
  jobs: [] as Array<{ id: string; status: string }>,
  retires: [] as string[],
}));

vi.mock("@/auth", () => ({ auth: vi.fn() }));
vi.mock("../_auth", () => ({
  requireAdmin: vi.fn(async () => ({ userId: "a", email: "a@example.test", role: "admin" })),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    coverageCampaign: {
      findUnique: async () => ({ status: h.statut, recurringSchedule: null }),
      update: async () => ({}),
      delete: async () => ({}),
    },
    contentGenJob: {
      findMany: async (a: { where: { status: string } }) =>
        h.jobs.filter((j) => j.status === a.where.status).map((j) => ({ id: j.id })),
      updateMany: async (a: { where: { status?: string }; data: { status?: string } }) => {
        const vises = h.jobs.filter((j) => !a.where.status || j.status === a.where.status);
        for (const j of vises) Object.assign(j, a.data);
        return { count: vises.length };
      },
    },
    $transaction: (ops: Promise<unknown>[]) => Promise.all(ops),
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ headers: vi.fn() }));
vi.mock("bullmq", () => ({
  Queue: vi.fn().mockImplementation(() => ({
    getJob: async (id: string) => ({
      getState: async () => "delayed",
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

import { archiveCampaign, deleteCampaignPermanently } from "../coverage";

const ID = "3f0e2a10-6c4b-4d2e-9f51-0b7a1c8d4e62";

beforeEach(() => {
  process.env.REDIS_URL = "redis://test.invalid:6379";
  h.statut = "completed";
  h.retires.length = 0;
  h.jobs = [
    { id: "j1", status: "queued" },
    { id: "j2", status: "published" },
  ];
});

describe.each([
  ["archivage", () => archiveCampaign(ID)],
  ["suppression", () => deleteCampaignPermanently(ID)],
])("%s d'une campagne", (_nom, agir) => {
  it("terminée : les articles encore en file sont annulés et retirés", async () => {
    await agir();
    expect(h.jobs.map((j) => j.status)).toEqual(["cancelled", "published"]);
    expect(h.retires).toEqual(["gen-j1"]);
  });

  it("encore active : rien n'est annulé (comportement inchangé)", async () => {
    h.statut = "running";
    await agir();
    expect(h.jobs[0]!.status).toBe("queued");
    expect(h.retires).toEqual([]);
  });
});
