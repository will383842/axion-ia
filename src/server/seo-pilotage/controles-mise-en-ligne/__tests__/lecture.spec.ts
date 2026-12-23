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

  it("garde 30 relevés au plus et écarte les lignes illisibles", async () => {
    const entrees = [{ sha: 4 }, ...Array.from({ length: 35 }, (_, n) => entree(n))];
    const lu = await lireJournalControles(base({ entrees }) as never);
    expect(lu).toHaveLength(30);
    expect(lu![0]!.sha).toBe("sha0");
  });

  it("base en panne : `null`, jamais un journal vide", async () => {
    const db = { setting: { findUnique: vi.fn(async () => Promise.reject(new Error("panne"))) } };
    expect(await lireJournalControles(db as never)).toBeNull();
  });
});
