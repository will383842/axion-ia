import { describe, expect, it, vi } from "vitest";
import {
  estimerCoutVoyage,
  formaterRapportRattrapage,
  lireArgumentsRattrapage,
  rattraperVecteursVoyage,
  type PortsRattrapage,
} from "../rattrapage-voyage";

const art = (id: string, n = 4000) => ({
  id,
  title: `Titre ${id}`,
  metaDescription: "meta",
  bodyText: "mot ".repeat(n / 4),
  bodyHtml: null,
});

function ports(articles = [art("a1"), art("a2"), art("a3")]) {
  const ecrire = vi.fn(async () => true);
  const embedLot = vi.fn(async (t: ReadonlyArray<string>) => ({
    ok: true as const,
    embeddings: t.map(() => Array.from({ length: 1024 }, () => 0.1)),
    tokensUsed: t.length * 10,
  }));
  const p: PortsRattrapage = {
    cleDisponible: () => true,
    coupureActive: async () => false,
    candidats: async (max) => articles.slice(0, max),
    embedLot,
    ecrire,
  };
  return { p, ecrire, embedLot };
}

describe("rattraperVecteursVoyage", () => {
  it("essai à blanc par défaut : compte, estime le coût, n'appelle ni Voyage ni la base", async () => {
    const { p, ecrire, embedLot } = ports();
    const r = await rattraperVecteursVoyage(p, { ecrire: false, max: 100 });
    expect(r.issue).toBe("essai");
    expect(r.candidats).toBe(3);
    expect(r.tokensEstimes).toBeGreaterThan(0);
    expect(r.coutEstimeUsd).toBeGreaterThan(0);
    expect(embedLot).not.toHaveBeenCalled();
    expect(ecrire).not.toHaveBeenCalled();
    expect(formaterRapportRattrapage(r)).toContain("ESSAI À BLANC");
  });

  it("--ecrire : vectorise par lots et n'écrit que les colonnes encore NULL", async () => {
    const { p, ecrire, embedLot } = ports();
    const r = await rattraperVecteursVoyage(p, { ecrire: true, max: 100 });
    expect(r.issue).toBe("fait");
    expect(r.ecrits).toBe(3);
    expect(embedLot).toHaveBeenCalledOnce();
    expect(ecrire).toHaveBeenCalledTimes(3);
  });

  it("idempotent : plus aucun candidat, rien à faire", async () => {
    const { p, embedLot } = ports([]);
    const r = await rattraperVecteursVoyage(p, { ecrire: true, max: 100 });
    expect(r.issue).toBe("rien_a_faire");
    expect(embedLot).not.toHaveBeenCalled();
  });

  it("clé absente ou coupure d'urgence : rien d'appelé", async () => {
    const a = ports();
    expect(
      (
        await rattraperVecteursVoyage(
          { ...a.p, cleDisponible: () => false },
          { ecrire: true, max: 9 },
        )
      ).issue,
    ).toBe("refuse");
    expect(
      (
        await rattraperVecteursVoyage(
          { ...a.p, coupureActive: async () => true },
          { ecrire: true, max: 9 },
        )
      ).issue,
    ).toBe("refuse");
    expect(a.embedLot).not.toHaveBeenCalled();
  });

  it("une panne Voyage arrête proprement (rien d'écrit pour le lot)", async () => {
    const a = ports();
    const p = { ...a.p, embedLot: async () => ({ ok: false as const, raison: "rate_limited" }) };
    const r = await rattraperVecteursVoyage(p, { ecrire: true, max: 9 });
    expect(r.issue).toBe("interrompu");
    expect(a.ecrire).not.toHaveBeenCalled();
  });

  it("un vecteur de mauvaise dimension n'est jamais écrit", async () => {
    const a = ports();
    const p = {
      ...a.p,
      embedLot: async (t: ReadonlyArray<string>) => ({
        ok: true as const,
        embeddings: t.map(() => [1, 2]),
        tokensUsed: 1,
      }),
    };
    const r = await rattraperVecteursVoyage(p, { ecrire: true, max: 9 });
    expect(a.ecrire).not.toHaveBeenCalled();
    expect(r.erreurs).toBe(3);
  });
});

describe("coût et arguments", () => {
  it("estimerCoutVoyage : tokens ≈ caractères / 3, prix par million paramétrable", () => {
    const e = estimerCoutVoyage(3_000_000, 0.06);
    expect(e.tokens).toBe(1_000_000);
    expect(e.usd).toBeCloseTo(0.06, 5);
  });
  it("arguments : --ecrire, --max borné", () => {
    expect(lireArgumentsRattrapage([])).toEqual({ ecrire: false, max: 2000 });
    expect(lireArgumentsRattrapage(["--ecrire", "--max=50"])).toEqual({ ecrire: true, max: 50 });
    expect(typeof lireArgumentsRattrapage(["--max=0"])).toBe("string");
    expect(typeof lireArgumentsRattrapage(["--x"])).toBe("string");
  });
});
