import { describe, expect, it } from "vitest";
// @ts-expect-error module .mjs sans types
import { fenetres, totaux, rendreResume } from "../../../scripts/perf/suivi-gsc-galerie.mjs";

describe("suivi GSC galerie (G6)", () => {
  it("deux fenêtres de 7 jours consécutives, finissant à J-3", () => {
    const f = fenetres(new Date("2026-12-07T08:00:00Z"));
    expect(f.courante).toEqual({ debut: "2026-11-28", fin: "2026-12-04" });
    expect(f.precedente).toEqual({ debut: "2026-11-21", fin: "2026-11-27" });
  });

  it("totaux : position pondérée par les impressions", () => {
    const t = totaux([
      { keys: ["https://x/fr/galerie/a"], impressions: 100, clicks: 5, position: 10 },
      { keys: ["https://x/fr/galerie/b"], impressions: 300, clicks: 3, position: 2 },
    ]);
    expect(t).toMatchObject({ impressions: 400, clics: 8, pages: 2 });
    expect(t.position).toBeCloseTo(4);
    expect(t.ctr).toBeCloseTo(0.02);
  });

  it("le résumé ne contient ni URL de page ni requête", () => {
    const m = { cur: totaux([{ keys: ["https://secret.example/fr/galerie/a"], impressions: 10, clicks: 1, position: 3 }]), prec: totaux([]) };
    const md = rendreResume(fenetres(new Date("2026-12-07T08:00:00Z")), { web: m, image: m });
    expect(md).not.toContain("secret.example");
    expect(md).toContain("nouveau");
  });
});
