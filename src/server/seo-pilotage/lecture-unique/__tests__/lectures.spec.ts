import { describe, it, expect, vi } from "vitest";
import { construireAFaireMaintenant } from "../a-faire-maintenant";
import { lireSommeClicsGoogle } from "../clics-google";
import { lireDepensesUsd, lireDepensesParFournisseur } from "../depenses";

describe("lireSommeClicsGoogle", () => {
  it("somme sur le web par défaut, une page ou tout le site", async () => {
    const aggregate = vi.fn().mockResolvedValue({
      _sum: { clics: 12, impressions: 400, positionSum: 2000 },
    });
    const r = await lireSommeClicsGoogle({ gscPageJour: { aggregate } } as never, {
      chemin: "/fr/x",
      debut: new Date("2026-11-01T00:00:00Z"),
    });
    expect(r).toEqual({ clics: 12, impressions: 400, positionSum: 2000 });
    expect(aggregate.mock.calls[0]![0].where).toMatchObject({
      chemin: "/fr/x",
      typeRecherche: "web",
    });
  });

  it("une panne remonte à l'appelant (jamais un zéro silencieux)", async () => {
    const aggregate = vi.fn().mockRejectedValue(new Error("db"));
    await expect(
      lireSommeClicsGoogle({ gscPageJour: { aggregate } } as never, { debut: new Date() }),
    ).rejects.toThrow("db");
  });
});

describe("dépenses", () => {
  it("total en dollars, filtre par date ou par job", async () => {
    const aggregate = vi.fn().mockResolvedValue({ _sum: { costUsd: "1.25" } });
    const db = { costLedger: { aggregate } } as never;
    expect(await lireDepensesUsd(db, { jobId: "j1" })).toBe(1.25);
    expect(aggregate.mock.calls[0]![0].where).toEqual({ jobId: "j1" });
    aggregate.mockResolvedValue({ _sum: { costUsd: null } });
    expect(await lireDepensesUsd(db)).toBe(0);
  });

  it("filtre par rôle, combinable avec la date", async () => {
    const aggregate = vi.fn().mockResolvedValue({ _sum: { costUsd: "2" } });
    const db = { costLedger: { aggregate } } as never;
    const depuis = new Date("2026-01-01T00:00:00Z");
    expect(await lireDepensesUsd(db, { depuis, role: "r1" })).toBe(2);
    expect(aggregate.mock.calls[0]![0].where).toEqual({ role: "r1", timestamp: { gte: depuis } });
  });

  it("par fournisseur", async () => {
    const groupBy = vi
      .fn()
      .mockResolvedValue([
        { provider: "a", _sum: { costUsd: "2", tokensInput: 10, tokensOutput: null } },
      ]);
    const r = await lireDepensesParFournisseur({ costLedger: { groupBy } } as never, new Date());
    expect(r).toEqual([{ provider: "a", costUsd: 2, tokensInput: 10, tokensOutput: 0 }]);
  });
});

describe("construireAFaireMaintenant", () => {
  const lien = { onglet: "google", texte: "Voir" };
  const prob = (n: number) => ({ id: `p${n}`, titre: `Problème ${n}`, quoiFaire: "", lien });

  it("problèmes d'abord, trois lignes au plus, le reste compté", () => {
    const r = construireAFaireMaintenant({
      problemes: [prob(1), prob(2)],
      aValider: {
        etat: "ok",
        lignes: [
          { id: "v1", phrase: "2 textes", lien },
          { id: "v2", phrase: "x", lien },
        ],
      },
    });
    expect(r.lignes.map((l) => l.id)).toEqual(["p1", "p2", "v1"]);
    expect(r.autres).toBe(1);
    expect(r.incomplet).toBe(false);
  });

  it("section à valider illisible : marquée incomplète, jamais « rien à faire »", () => {
    const r = construireAFaireMaintenant({
      problemes: [],
      aValider: { etat: "indisponible", phrase: "…" },
    });
    expect(r.lignes).toEqual([]);
    expect(r.incomplet).toBe(true);
  });
});
