import { describe, expect, it } from "vitest";
import { LIEN_RAPPORT_PAGES, motifsAValider } from "../motifs-a-valider";

const serie = (apres: number) => ({
  motif: "motif-fictif",
  points: [
    { jour: "2030-01-01", adresses: 100 },
    { jour: "2030-01-10", adresses: apres },
  ],
});
const correction = [{ motif: "motif-fictif", appliqueeLe: "2030-01-01" }];

describe("motifsAValider (P-gsc-11)", () => {
  it("baisse de 35 % après correction : listé", () => {
    const r = motifsAValider([serie(65)], correction);
    expect(r).toEqual([
      { motif: "motif-fictif", avant: 100, apres: 65, baissePct: 35, lien: LIEN_RAPPORT_PAGES },
    ]);
  });
  it("baisse de 20 % : non listé", () => {
    expect(motifsAValider([serie(80)], correction)).toEqual([]);
  });
  it("sans correction enregistrée : non listé", () => {
    expect(motifsAValider([serie(10)], [])).toEqual([]);
  });
  it("baisse hors fenêtre de 14 jours : non listé", () => {
    const s = {
      motif: "motif-fictif",
      points: [
        { jour: "2030-01-01", adresses: 100 },
        { jour: "2030-02-01", adresses: 10 },
      ],
    };
    expect(motifsAValider([s], correction)).toEqual([]);
  });
});
