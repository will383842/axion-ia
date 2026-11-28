import { describe, expect, it } from "vitest";

import {
  calculerEffet,
  mediane,
  retourAutomatique,
  tirerGroupe,
  verdict,
  type Fenetre,
  type Releve,
} from "../mesure";

const f = (clics: number, impressions: number, position: number): Fenetre => ({
  clics,
  impressions,
  positionSum: position * impressions,
});
// Témoins stables : rapport 1.
const temoins = [1, 2, 3].map(() => ({ avant: f(100, 1000, 5), apres: f(100, 1000, 5) }));

const releve = (avant: Fenetre, apres: Fenetre): Releve => ({ avant, apres, temoins });
const mauvais = releve(f(100, 1000, 5), f(50, 900, 8)); // rapport 0,5 ; 50 clics perdus ; +3 places

describe("tirage du groupe témoin", () => {
  it("est déterministe", () => {
    for (const id of ["a", "b", "article-42", "/fr/blog/x"]) {
      expect(tirerGroupe(id)).toBe(tirerGroupe(id));
    }
  });
  it("respecte la part, à peu près (≈ 20 %)", () => {
    const n = 5000;
    const t = Array.from({ length: n }, (_, i) => tirerGroupe(`page-${i}`)).filter(
      (g) => g === "temoin",
    ).length;
    expect(t / n).toBeGreaterThan(0.17);
    expect(t / n).toBeLessThan(0.23);
  });
  it("part 0 : jamais de témoin ; part 1 : toujours", () => {
    expect(tirerGroupe("x", 0)).toBe("traite");
    expect(tirerGroupe("x", 1)).toBe("temoin");
  });
});

describe("différence de différences", () => {
  it("médiane", () => {
    expect(mediane([3, 1, 2])).toBe(2);
    expect(mediane([1, 2, 3, 4])).toBe(2.5);
    expect(mediane([])).toBeNull();
  });
  it("neutralise une baisse commune à tous (saisonnalité)", () => {
    const baisse = [1, 2, 3].map(() => ({ avant: f(100, 1000, 5), apres: f(50, 1000, 5) }));
    const e = calculerEffet({ avant: f(100, 1000, 5), apres: f(50, 1000, 5), temoins: baisse });
    expect(e.rapport).toBeCloseTo(1);
    expect(e.clicsPerdus).toBeCloseTo(0);
  });
});

describe("verdict", () => {
  it("non concluant sous 300 impressions avant", () => {
    const peu = releve(f(10, 299, 5), f(1, 200, 9));
    expect(verdict([peu, peu])).toBe("non_concluant");
  });
  it("non concluant sans témoin utilisable", () => {
    const sans: Releve = { avant: f(100, 1000, 5), apres: f(50, 900, 8), temoins: [] };
    expect(verdict([sans, sans])).toBe("non_concluant");
  });
  it("deux relevés consécutifs exigés pour confirmer", () => {
    expect(verdict([mauvais])).toBe("degradation_unique");
    expect(verdict([mauvais, mauvais])).toBe("degradation_confirmee");
    const bon = releve(f(100, 1000, 5), f(100, 1000, 5));
    expect(verdict([mauvais, bon])).toBe("neutre");
    expect(verdict([bon, mauvais])).toBe("degradation_unique");
  });
  it("exige aussi 20 clics perdus et 2 places perdues", () => {
    const peuDeClics = releve(f(30, 1000, 5), f(15, 900, 8)); // 15 clics perdus
    expect(verdict([peuDeClics, peuDeClics])).toBe("neutre");
    const positionTenue = releve(f(100, 1000, 5), f(50, 900, 5.5));
    expect(verdict([positionTenue, positionTenue])).toBe("neutre");
  });
  it("amélioration", () => {
    const mieux = releve(f(100, 1000, 6), f(150, 1200, 4));
    expect(verdict([mieux, mieux])).toBe("amelioration");
  });
  it("aucun relevé : non concluant", () => {
    expect(verdict([])).toBe("non_concluant");
  });
});

describe("données invalides et cas limites", () => {
  const ok = f(100, 1000, 5);
  it("NaN sur les impressions avant : non concluant", () => {
    const r = releve(f(100, Number.NaN, 5), f(150, 1200, 4));
    expect(verdict([r, r])).toBe("non_concluant");
  });
  it("NaN ou clics négatifs après : non concluant, jamais une dégradation", () => {
    for (const apres of [
      { ...ok, clics: Number.NaN },
      { ...ok, clics: -50 },
    ]) {
      const r = releve(ok, apres);
      expect(verdict([r, r])).toBe("non_concluant");
    }
  });
  it("un témoin corrompu n'est pas compté", () => {
    const e = calculerEffet({
      avant: ok,
      apres: ok,
      temoins: [...temoins, { avant: ok, apres: { ...ok, clics: Number.NaN } }],
    });
    expect(e.temoinsUtilises).toBe(3);
  });
  it("moins de 3 témoins : non concluant", () => {
    const deux: Releve = { ...mauvais, temoins: temoins.slice(0, 2) };
    expect(verdict([deux, deux])).toBe("non_concluant");
  });
  it("témoins sans clic avant, ou page sans clic avant : non concluant", () => {
    const zero = [1, 2, 3].map(() => ({ avant: f(0, 1000, 5), apres: f(0, 1000, 5) }));
    const a: Releve = { ...mauvais, temoins: zero };
    expect(verdict([a, a])).toBe("non_concluant");
    const b: Releve = { avant: f(0, 1000, 5), apres: f(5, 900, 8), temoins };
    expect(verdict([b, b])).toBe("non_concluant");
  });
  it("J+21 sous 300 impressions, J+28 au-dessus : non concluant", () => {
    const peu = releve(f(100, 299, 5), f(50, 200, 8));
    expect(verdict([peu, mauvais])).toBe("non_concluant");
  });
});

describe("retour automatique", () => {
  it("seulement si retour_auto=true ET dégradation confirmée", () => {
    expect(retourAutomatique("degradation_confirmee", true)).toBe(true);
    expect(retourAutomatique("degradation_confirmee", false)).toBe(false);
    for (const v of ["non_concluant", "neutre", "amelioration", "degradation_unique"] as const) {
      expect(retourAutomatique(v, true)).toBe(false);
    }
  });
});
