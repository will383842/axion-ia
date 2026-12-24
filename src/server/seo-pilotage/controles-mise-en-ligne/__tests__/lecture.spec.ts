import { describe, expect, it, vi } from "vitest";
import { CLE_JOURNAL_CONTROLES, lireJournalControles } from "../lecture";

const base = (value: unknown) => ({
  setting: { findUnique: vi.fn(async () => (value === undefined ? null : { value })) },
});

const entree = (n: number) => ({
  le: "2026-12-23T10:00:00.000Z",
  sha: `sha${n}`,
  shaPrecedent: null,
  gabarits: {},
  ecarts: [],
  favicon: { urls: [], ecarts: [], changee: false },
});

describe("lecture du journal des contrôles après mise en ligne", () => {
  it("lit la clé que la route remplit", async () => {
    const db = base(undefined);
    expect(await lireJournalControles(db as never)).toEqual([]);
    expect(db.setting.findUnique).toHaveBeenCalledWith({ where: { key: CLE_JOURNAL_CONTROLES } });
    expect(CLE_JOURNAL_CONTROLES).toBe("seo_controles_mise_en_ligne");
  });

  it("garde 30 relevés au plus et écarte les anciennes lignes illisibles", async () => {
    const entrees = [entree(0), { sha: 4 }, ...Array.from({ length: 34 }, (_, n) => entree(n + 1))];
    const lu = await lireJournalControles(base({ entrees }) as never);
    expect(lu).toHaveLength(30);
    expect(lu![0]!.sha).toBe("sha0");
  });

  it.each([
    ["aucun relevé lisible", { entrees: [{ sha: 4 }] }],
    ["le plus récent illisible", { entrees: [{ sha: 4 }, entree(1)] }],
    ["valeur sans liste", { entrees: "x" }],
  ])("%s : `null`, jamais « pas encore de contrôle » ni un ancien « en règle »", async (_n, v) => {
    expect(await lireJournalControles(base(v) as never)).toBeNull();
  });

  it("rend les constats de poids (R3) quand le relevé en porte", async () => {
    const constats = [
      { gabarit: "/fr", mesure: "head", niveau: "alerte", valeur: 250_000, plafond: 300_000 },
    ];
    const lu = await lireJournalControles(base({ entrees: [{ ...entree(0), constats }] }) as never);
    expect(lu![0]!.constats).toEqual(constats);
  });

  it("base en panne : `null`, jamais un journal vide", async () => {
    const db = { setting: { findUnique: vi.fn(async () => Promise.reject(new Error("panne"))) } };
    expect(await lireJournalControles(db as never)).toBeNull();
  });
});
