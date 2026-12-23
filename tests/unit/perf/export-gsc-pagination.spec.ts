import { describe, expect, it } from "vitest";
import {
  ROW_LIMIT,
  fenetreExport,
  fetchAllRows,
  parseArgs,
  rowsToCsvDimensions,
} from "../../../scripts/perf/export-gsc-search-analytics.mjs";

describe("export GSC — pagination et options", () => {
  it("pagine par startRow jusqu'à une page incomplète", async () => {
    const appels: number[] = [];
    const total = ROW_LIMIT * 2 + 7;
    const rows = await fetchAllRows(async (startRow: number, limit: number) => {
      appels.push(startRow);
      return Array.from({ length: Math.min(limit, total - startRow) }, () => ({ keys: ["a"] }));
    });
    expect(appels).toEqual([0, ROW_LIMIT, ROW_LIMIT * 2]);
    expect(rows).toHaveLength(total);
  });

  it("une page pleine suivie d'une page vide s'arrête", async () => {
    const appels: number[] = [];
    const rows = await fetchAllRows(async (startRow: number, limit: number) => {
      appels.push(startRow);
      return startRow === 0 ? Array.from({ length: limit }, () => ({ keys: [] })) : [];
    });
    expect(appels).toEqual([0, ROW_LIMIT]);
    expect(rows).toHaveLength(ROW_LIMIT);
  });

  it("sans option, aucun mode export (comportement historique)", () => {
    expect(parseArgs([]).dimensions).toBeNull();
  });

  it("valide les options", () => {
    expect(parseArgs(["--dimensions", "page,query", "--out", "x.csv", "--paginate"])).toMatchObject(
      {
        dimensions: ["page", "query"],
        paginate: true,
        months: 16,
        endOffsetDays: 3,
      },
    );
    expect(() => parseArgs(["--dimensions", "page"])).toThrow();
    expect(() => parseArgs(["--dimensions", "x", "--out", "o"])).toThrow();
    expect(() => parseArgs(["--bidon"])).toThrow();
  });

  it("fenêtre : fin = J-3, début = 16 mois avant", () => {
    expect(fenetreExport(new Date("2026-12-04T10:00:00Z"), 16, 3)).toEqual({
      startDate: "2025-08-01",
      endDate: "2026-12-01",
    });
  });

  it("CSV : guillemets échappés, une ligne par résultat", () => {
    const csv = rowsToCsvDimensions(
      [{ keys: ["/p", 'a "b"'], clicks: 1, impressions: 2, ctr: 0.5, position: 3 }],
      ["page", "query"],
    );
    expect(csv).toBe(
      'page,query,clicks,impressions,ctr,position\n"/p","a ""b""",1,2,0.5000,3.00\n',
    );
  });

  it("CSV : préfixe d'une apostrophe les valeurs qui ressemblent à une formule", () => {
    const csv = rowsToCsvDimensions(
      [
        { keys: ["=SUM(A1)"], clicks: 1, impressions: 1, ctr: 1, position: 1 },
        { keys: ["+1"], clicks: 1, impressions: 1, ctr: 1, position: 1 },
        { keys: ["-1"], clicks: 1, impressions: 1, ctr: 1, position: 1 },
        { keys: ["@x"], clicks: 1, impressions: 1, ctr: 1, position: 1 },
        { keys: ["\tx"], clicks: 1, impressions: 1, ctr: 1, position: 1 },
        { keys: ["\rx"], clicks: 1, impressions: 1, ctr: 1, position: 1 },
        { keys: ["\ny"], clicks: 1, impressions: 1, ctr: 1, position: 1 },
        { keys: ["normal"], clicks: 1, impressions: 1, ctr: 1, position: 1 },
      ],
      ["query"],
    );
    expect(csv).toContain('"\'=SUM(A1)"');
    expect(csv).toContain('"\'+1"');
    expect(csv).toContain('"\'-1"');
    expect(csv).toContain('"\'@x"');
    expect(csv).toContain('"\'\tx"');
    // \r et \n en tête : préfixés, puis aplatis en espace par la cellule.
    // Charges distinctes : sur main, seul \r était préfixé (\n donnait " y").
    expect(csv).toContain('"\' x"');
    expect(csv).toContain('"\' y"');
    expect(csv).not.toMatch(/"[\r\n]/);
    expect(csv).toContain('"normal"');
  });
});
