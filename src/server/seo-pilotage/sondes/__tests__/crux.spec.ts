import { describe, expect, it, vi } from "vitest";

import { POINTS_HISTORIQUE_MAX, sondeCruxHistorique } from "../crux";

const rep = (corps: unknown, status = 200) => new Response(JSON.stringify(corps), { status });

function historique(n: number, lcp: number) {
  const suite = (v: number) => ({
    percentilesTimeseries: { p75s: Array.from({ length: n }, () => v) },
  });
  return {
    record: {
      metrics: {
        largest_contentful_paint: suite(lcp),
        interaction_to_next_paint: suite(90),
        cumulative_layout_shift: { percentilesTimeseries: { p75s: Array(n).fill("0.02") } },
      },
      collectionPeriods: Array.from({ length: n }, (_, i) => ({
        lastDate: { year: 2026, month: 1, day: i + 1 },
      })),
    },
  };
}

describe("CrUX historique", () => {
  it("clé absente : indisponible, aucun appel", async () => {
    const f = vi.fn();
    const r = await sondeCruxHistorique({ cle: undefined, fetcher: f as never, pages: ["/fr"] });
    expect(r.statut).toBe("indisponible");
    expect(f).not.toHaveBeenCalled();
  });

  it("interroge PHONE puis DESKTOP (page + origine)", async () => {
    const f = vi.fn(async () => rep(historique(10, 1800)));
    const r = await sondeCruxHistorique({ cle: "k", fetcher: f as never, pages: ["/fr", "/fr/a"] });
    if (r.statut === "indisponible") throw new Error("attendu : séries");
    const corps = (f.mock.calls as unknown as [string, RequestInit][]).map(
      ([, i]) => JSON.parse(String(i.body)) as { formFactor: string },
    );
    expect(corps.map((c) => c.formFactor)).toEqual([
      "PHONE",
      "PHONE",
      "PHONE",
      "DESKTOP",
      "DESKTOP",
      "DESKTOP",
    ]);
    expect(String((f.mock.calls[0] as unknown[])[0])).toContain("queryHistoryRecord");
    expect(r.series.map((s) => s.formFactor)).toEqual(corps.map((c) => c.formFactor));
    expect(r.statut).toBe("ok");
  });

  it("25 points au plus, p75 seulement", async () => {
    const f = vi.fn(async () => rep(historique(40, 1800)));
    const r = await sondeCruxHistorique({ cle: "k", fetcher: f as never, pages: ["/fr"] });
    if (r.statut === "indisponible") throw new Error("attendu : séries");
    for (const s of r.series) {
      expect(s.points).toHaveLength(POINTS_HISTORIQUE_MAX);
      expect(Object.keys(s.points[0] ?? {}).sort()).toEqual(["cls", "inp", "lcp", "semaine"]);
    }
    expect(r.series[0]?.points[24]?.semaine).toBe("2026-1-40".replace("1-", "01-"));
  });

  it("404 (pas assez de données) : « inconnu », jamais zéro", async () => {
    const f = vi.fn(async () => rep({}, 404));
    const r = await sondeCruxHistorique({ cle: "k", fetcher: f as never, pages: ["/fr"] });
    if (r.statut === "indisponible") throw new Error("attendu : séries");
    expect(r.series.every((s) => s.etat === "inconnu" && s.points.length === 0)).toBe(true);
    expect(JSON.stringify(r)).not.toMatch(/"lcp":0/);
    expect(r.statut).toBe("ok");
  });

  it("dépassement de budget : signale seulement", async () => {
    const f = vi.fn(async () => rep(historique(5, 4000)));
    const r = await sondeCruxHistorique({ cle: "k", fetcher: f as never, pages: ["/fr"] });
    expect(r.statut).toBe("signale");
  });

  it("5xx : série en erreur, le passage continue", async () => {
    const f = vi.fn(async () => rep({}, 503));
    const r = await sondeCruxHistorique({ cle: "k", fetcher: f as never, pages: ["/fr"] });
    if (r.statut === "indisponible") throw new Error("attendu : séries");
    expect(r.series).toHaveLength(4);
    expect(r.series.every((s) => s.etat === "erreur")).toBe(true);
  });
});
