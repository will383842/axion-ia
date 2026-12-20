import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ findMany: vi.fn(), count: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenJob: { findMany: h.findMany, count: h.count },
    coverageCampaign: { count: vi.fn() },
  },
}));
vi.mock("next/cache", () => ({
  unstable_cache: <T extends (...a: never[]) => unknown>(fn: T) => fn,
  revalidateTag: vi.fn(),
}));

import { compterARelire } from "../../compteurs";
import { filtreARelire } from "../../compteurs-donnees";
import { lireARelire } from "../lecture";

describe("lecture de la page « À relire »", () => {
  beforeEach(() => vi.clearAllMocks());

  it("le décompte de la page = compterARelire() (même filtre, total par count séparé)", async () => {
    h.count.mockResolvedValue(612);
    h.findMany.mockResolvedValue([]);
    const { total, fiches } = await lireARelire();
    expect(total).toBe(await compterARelire());
    expect(fiches).toHaveLength(0);
    expect(h.findMany.mock.calls[0]![0].where).toEqual(filtreARelire());
    for (const appel of h.count.mock.calls) expect(appel[0]).toEqual({ where: filtreARelire() });
  });

  it("lit la relecture (id, statut) avec le job", async () => {
    h.count.mockResolvedValue(0);
    h.findMany.mockResolvedValue([]);
    await lireARelire();
    expect(h.findMany.mock.calls[0]![0].select.reviewQueue).toEqual({
      select: { id: true, status: true },
    });
  });

  it("une panne de base remonte", async () => {
    h.count.mockRejectedValue(new Error("base absente"));
    h.findMany.mockResolvedValue([]);
    await expect(lireARelire()).rejects.toThrow("base absente");
  });
});
