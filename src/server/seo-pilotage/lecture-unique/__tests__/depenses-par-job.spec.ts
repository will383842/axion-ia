/** L4 — les lectures « par job / par rôle » vivent dans le module canonique des dépenses. */
import { describe, expect, it, vi } from "vitest";

import { lireCoutsParJobEtRole, lireDepensesParRoleDuJob, lireDepensesUsd } from "../depenses";

describe("lireCoutsParJobEtRole", () => {
  it("même requête qu'avant : fenêtre, rôle non nul, borne optionnelle, jetons non lus", async () => {
    const findMany = vi.fn().mockResolvedValue([
      { jobId: "j1", role: "redacteur", costUsd: "1.2345" },
      { jobId: null, role: "analyste", costUsd: 0.5 },
    ]);
    const depuis = new Date("2026-12-01T00:00:00Z");
    const avant = new Date("2026-12-08T00:00:00Z");
    const r = await lireCoutsParJobEtRole({ costLedger: { findMany } } as never, {
      depuis,
      avant,
      limite: 11,
    });
    expect(findMany).toHaveBeenCalledWith({
      where: { timestamp: { gte: depuis, lt: avant }, role: { not: null } },
      select: { jobId: true, role: true, costUsd: true },
      take: 11,
    });
    expect(r).toEqual([
      { jobId: "j1", role: "redacteur", costUsd: 1.2345 },
      { jobId: null, role: "analyste", costUsd: 0.5 },
    ]);
  });
  it("sans borne ni limite : ni `lt` ni `take`", async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    await lireCoutsParJobEtRole({ costLedger: { findMany } } as never, { depuis: new Date(0) });
    const arg = findMany.mock.calls[0]![0];
    expect(arg.where.timestamp).toEqual({ gte: new Date(0) });
    expect("take" in arg).toBe(false);
  });
  it("une panne est laissée à l'appelant (jamais 0 $)", async () => {
    const findMany = vi.fn().mockRejectedValue(new Error("db"));
    await expect(
      lireCoutsParJobEtRole({ costLedger: { findMany } } as never, { depuis: new Date(0) }),
    ).rejects.toThrow("db");
  });
});

describe("lireDepensesParRoleDuJob", () => {
  it("somme par rôle d'un job, rôle absent nommé", async () => {
    const groupBy = vi.fn().mockResolvedValue([
      { role: "redacteur", _sum: { costUsd: "2.5000" } },
      { role: null, _sum: { costUsd: null } },
    ]);
    const r = await lireDepensesParRoleDuJob({ costLedger: { groupBy } } as never, "j1");
    expect(groupBy).toHaveBeenCalledWith({
      by: ["role"],
      where: { jobId: "j1", role: { not: null } },
      _sum: { costUsd: true },
    });
    expect(r).toEqual([
      { role: "redacteur", usd: 2.5 },
      { role: "(sans rôle)", usd: 0 },
    ]);
  });
});

describe("lireDepensesUsd d'un job (essai Claude)", () => {
  it("filtre par jobId", async () => {
    const aggregate = vi.fn().mockResolvedValue({ _sum: { costUsd: "0.8123" } });
    expect(await lireDepensesUsd({ costLedger: { aggregate } } as never, { jobId: "j9" })).toBe(
      0.8123,
    );
    expect(aggregate).toHaveBeenCalledWith({ _sum: { costUsd: true }, where: { jobId: "j9" } });
  });
});
