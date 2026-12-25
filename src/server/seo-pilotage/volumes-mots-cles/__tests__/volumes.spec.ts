import { describe, expect, it } from "vitest";
import {
  classerMotsCles,
  choisirLot,
  estPlace,
  fusionnerVolume,
  normaliserRequete,
  volumeMensuelBing,
  type CarteVolumes,
  type Candidat,
  type EntreeVolume,
} from "../volumes";

const sem = (i: number, impressions: number) => ({
  semaine: new Date(Date.UTC(2026, 0, 5 + 7 * i)),
  impressions,
});
const entree = (over: Partial<EntreeVolume> = {}): EntreeVolume => ({
  v: 10,
  bing: 10,
  gsc: 0,
  place: false,
  pos: null,
  le: "2026-12-01",
  ex: "x",
  ...over,
});
const cand = (terme: string, extra: Partial<Candidat> = {}): Candidat => ({
  cle: normaliserRequete(terme),
  terme,
  source: "campagne",
  ...extra,
});

describe("volumeMensuelBing", () => {
  it("12 semaines : somme × 52/12/12", () => {
    const l = Array.from({ length: 12 }, (_, i) => sem(i, 12));
    expect(volumeMensuelBing(l)).toBe(52);
  });
  it("garde les 12 dernières semaines seulement", () => {
    const l = [
      ...Array.from({ length: 5 }, (_, i) => sem(i, 10_000)),
      ...Array.from({ length: 12 }, (_, i) => sem(i + 5, 12)),
    ];
    expect(volumeMensuelBing(l)).toBe(52);
  });
  it("moins de 4 semaines : null", () => {
    expect(volumeMensuelBing([sem(0, 5), sem(1, 5), sem(2, 5)])).toBeNull();
    expect(volumeMensuelBing([])).toBeNull();
  });
});

describe("fusionnerVolume", () => {
  it("max(Bing, GSC/3) ; une source ; aucune", () => {
    expect(fusionnerVolume({ bing: 40, gsc: 90 })).toBe(40);
    expect(fusionnerVolume({ bing: 10, gsc: 90 })).toBe(30);
    expect(fusionnerVolume({ bing: 25, gsc: 0 })).toBe(25);
    expect(fusionnerVolume({ bing: null, gsc: 31 })).toBe(10);
    expect(fusionnerVolume({ bing: null, gsc: 0 })).toBeNull();
    expect(fusionnerVolume({ bing: 0, gsc: 0 })).toBe(0);
  });
});

describe("estPlace", () => {
  it("position 20 oui, 20,1 non, Bing seul bing", () => {
    expect(estPlace({ gsc: 3, pos: 20, placeBing: false })).toBe(true);
    expect(estPlace({ gsc: 3, pos: 20.1, placeBing: false })).toBe(false);
    expect(estPlace({ gsc: 0, pos: null, placeBing: true })).toBe("bing");
    expect(estPlace({ gsc: 3, pos: 5, placeBing: true })).toBe(true);
    expect(estPlace({ gsc: 0, pos: null, placeBing: false })).toBe(false);
  });
});

describe("choisirLot", () => {
  const now = new Date("2026-12-21T08:00:00Z");
  it("jamais mesurés d'abord (plan proche avant), puis mesures de plus de 90 jours ; récents exclus", () => {
    const cs = [
      cand("ancien zeta"),
      cand("recent zeta"),
      cand("neuf campagne"),
      cand("plan lointain", { source: "plan365", jourCible: "2027-09-01" }),
      cand("plan proche", { source: "plan365", jourCible: "2027-01-10" }),
      cand("plan prioritaire", { source: "plan365", jourCible: "2027-06-01", prioritaire: true }),
    ];
    const carte: CarteVolumes = {
      [normaliserRequete("ancien zeta")]: entree({ le: "2026-08-01" }),
      [normaliserRequete("recent zeta")]: entree({ le: "2026-12-10" }),
    };
    const lot = choisirLot(cs, carte, now, 10).map((c) => c.terme);
    expect(lot).toEqual([
      "plan prioritaire",
      "plan proche",
      "plan lointain",
      "neuf campagne",
      "ancien zeta",
    ]);
  });
  it("borne respectée ; clé normalisée comptée une fois", () => {
    const cs = [cand("Audit IA PME"), cand("pme audit ia"), cand("autre"), cand("encore")];
    expect(choisirLot(cs, {}, now, 2)).toHaveLength(2);
    expect(choisirLot(cs, {}, now, 10)).toHaveLength(3);
    expect(choisirLot(cs, {}, now, 0)).toHaveLength(0);
  });
});

describe("classerMotsCles", () => {
  it("volume desc, puis non placé d'abord, déterministe", () => {
    const cs = [
      cand("bravo cloud"),
      cand("alpha cloud"),
      cand("charlie cloud"),
      cand("delta cloud"),
    ];
    const carte: CarteVolumes = {
      [normaliserRequete("alpha cloud")]: entree({ v: 10, place: true }),
      [normaliserRequete("bravo cloud")]: entree({ v: 10, place: false }),
      [normaliserRequete("charlie cloud")]: entree({ v: 50 }),
    };
    const r = classerMotsCles(carte, cs).map((l) => l.terme);
    expect(r).toEqual(["charlie cloud", "bravo cloud", "alpha cloud", "delta cloud"]);
    expect(classerMotsCles(carte, [...cs].reverse()).map((l) => l.terme)).toEqual(r);
  });
});
