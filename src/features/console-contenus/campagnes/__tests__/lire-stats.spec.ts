import { beforeEach, describe, expect, it, vi } from "vitest";

const groupBy = vi.hoisted(() => vi.fn());
vi.mock("@/lib/prisma", () => ({ prisma: { contentGenJob: { groupBy } } }));

import { lireStatsCampagnes } from "../lire-stats";

const ligne = (campaignId: string, status: string, n: number, cout: unknown) => ({
  campaignId,
  status,
  _count: { _all: n },
  _sum: { costUsd: cout },
});

beforeEach(() => {
  groupBy.mockReset();
});

describe("chiffres des campagnes", () => {
  it("deux requêtes en tout, même pour 200 campagnes", async () => {
    groupBy.mockResolvedValue([]);
    const ids = Array.from({ length: 200 }, (_, i) => `c${i}`);
    const stats = await lireStatsCampagnes(ids);
    expect(groupBy).toHaveBeenCalledTimes(2);
    expect(stats.size).toBe(200);
    expect(stats.get("c0")).toEqual({
      depenseUsd: 0,
      echecs: 0,
      bloques: 0,
      annules: 0,
      aRelire: 0,
    });
  });

  it("aucune campagne : aucune requête", async () => {
    expect((await lireStatsCampagnes([])).size).toBe(0);
    expect(groupBy).not.toHaveBeenCalled();
  });

  it("dépense = tous les statuts, échecs compris ; coût vide = 0 ; compteurs par statut", async () => {
    groupBy
      .mockResolvedValueOnce([
        ligne("a", "published", 3, "4.5000"),
        ligne("a", "failed", 2, 1.25),
        ligne("a", "cancelled", 1, null),
        ligne("a", "quarantined_critical", 1, 0.5),
        ligne("a", "quarantined_factcheck", 2, null),
      ])
      .mockResolvedValueOnce([{ campaignId: "a", _count: { _all: 7 } }]);
    expect((await lireStatsCampagnes(["a"])).get("a")).toEqual({
      depenseUsd: 6.25,
      echecs: 2,
      bloques: 3,
      annules: 1,
      aRelire: 7,
    });
  });

  it("« à relire » suit la règle commune (relecture en attente)", async () => {
    groupBy.mockResolvedValue([]);
    await lireStatsCampagnes(["a"]);
    expect(groupBy.mock.calls[1]![0].where).toEqual({
      AND: [
        { campaignId: { in: ["a"] } },
        { status: "needs_review", reviewQueue: { is: { status: "pending" } } },
      ],
    });
  });

  it("la panne remonte (la page affiche « indisponibles »)", async () => {
    groupBy.mockRejectedValue(new Error("panne"));
    await expect(lireStatsCampagnes(["a"])).rejects.toThrow("panne");
  });
});
