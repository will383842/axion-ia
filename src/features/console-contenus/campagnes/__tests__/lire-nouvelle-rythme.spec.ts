import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/content-gen/config-store", () => ({
  readContentGenConfigDirect: async (_c: string, defaut: unknown) => defaut,
}));

import { lireContexteNouvelle } from "../lire-nouvelle";

describe("rythme déjà engagé", () => {
  it("une campagne archivée n'occupe pas le plafond", async () => {
    const aggregate = vi.fn(async () => ({ _sum: { dailyArticles: 4 } }));
    const ctx = await lireContexteNouvelle(new Date("2026-12-28T10:00:00Z"), {
      contentGenJob: { groupBy: vi.fn(async () => []) },
      coverageCampaign: { aggregate },
    } as never);
    expect(ctx.dejaUtiliseJour).toBe(4);
    expect(aggregate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { status: { in: ["running", "scheduled"] }, archivedAt: null },
      }),
    );
  });
});
