import { describe, expect, it } from "vitest";
import { OBJECTIFS, type DefinitionObjectif } from "../cibles";
import {
  calculerCible,
  calculerTendance,
  evaluerObjectif,
  phraseTendance,
  valeurAttendue,
} from "../evaluation";

const def = (cle: string): DefinitionObjectif => {
  const d = OBJECTIFS.find((o) => o.cle === cle);
  if (!d) throw new Error(cle);
  return d;
};
const CLICS = def("clics");
const POSITION = def("position");
const INDEX = def("indexation");
// À mi-parcours : départ 2026-12-08, échéance 2027-03-08 (90 j) → 45 j = 2027-01-22.
const MI = "2027-01-22";

describe("objectifs : cibles en données", () => {
  it("les huit objectifs, cibles raisonnables et dates cohérentes", () => {
    expect(OBJECTIFS.map((o) => o.cle)).toEqual([
      "indexation",
      "clics",
      "position",
      "affichages",
      "citations-ia",
      "prospects",
      "resultats-enrichis",
      "bing-clics",
    ]);
    expect(def("resultats-enrichis").cible).toEqual({ mode: "absolue", valeur: 0 });
    expect(def("bing-clics").cible).toEqual({ mode: "relative", facteur: 1.3 });
    expect(def("indexation").cible).toEqual({ mode: "absolue", valeur: 90 });
    expect(CLICS.cible).toEqual({ mode: "relative", facteur: 1.3 });
    for (const o of OBJECTIFS) expect(o.echeanceLe > o.departLe).toBe(true);
  });
});

describe("calculerCible / trajectoire", () => {
  it("relative = départ × facteur ; delta = départ + delta ; absolue sans départ", () => {
    expect(calculerCible(CLICS, 1000)).toBeCloseTo(1300);
    expect(calculerCible(POSITION, 12)).toBe(11);
    expect(calculerCible(INDEX, null)).toBe(90);
    expect(calculerCible(CLICS, null)).toBeNull();
  });
  it("ligne droite : départ au départ, cible à l'échéance, bornée au-delà", () => {
    expect(valeurAttendue(CLICS, 1000, 1300, CLICS.departLe)).toBe(1000);
    expect(valeurAttendue(CLICS, 1000, 1300, MI)).toBeCloseTo(1150);
    expect(valeurAttendue(CLICS, 1000, 1300, "2027-12-01")).toBe(1300);
    expect(valeurAttendue(CLICS, null, 1300, MI)).toBeNull();
  });
});

describe("tendance", () => {
  it("sens inversé pour la position (baisser = progresser)", () => {
    expect(calculerTendance(POSITION, 10, 12)).toBe("progresse");
    expect(calculerTendance(POSITION, 14, 12)).toBe("recule");
    expect(calculerTendance(POSITION, 12.1, 12)).toBe("stagne");
  });
  it("tolérance relative pour un nombre", () => {
    expect(calculerTendance(CLICS, 1020, 1000)).toBe("stagne");
    expect(calculerTendance(CLICS, 1100, 1000)).toBe("progresse");
    expect(calculerTendance(CLICS, 900, 1000)).toBe("recule");
  });
  it("valeur absente : inconnue, jamais stagne", () => {
    expect(calculerTendance(CLICS, null, 1000)).toBe("inconnue");
    expect(calculerTendance(CLICS, 1000, null)).toBe("inconnue");
  });
});

describe("feu", () => {
  const m = (actuelle: number | null, il28: number | null, depart: number | null) => ({
    actuelle,
    il28,
    depart,
  });
  it("vert : au moins sur la ligne", () => {
    expect(evaluerObjectif(CLICS, m(1200, 1100, 1000), MI).feu).toBe("ok");
  });
  it("orange : progresse mais sous la ligne", () => {
    const e = evaluerObjectif(CLICS, m(1100, 1050, 1000), MI);
    expect(e.feu).toBe("attention");
    expect(e.tendance).toBe("progresse");
  });
  it("orange aussi quand ça stagne sous la ligne", () => {
    expect(evaluerObjectif(CLICS, m(1000, 1005, 1000), MI).feu).toBe("attention");
  });
  it("rouge : ça recule, même au-dessus de la ligne", () => {
    expect(evaluerObjectif(CLICS, m(1160, 1300, 1000), MI).feu).toBe("alerte");
  });
  it("position : 11 < 11,5 attendu = vert ; 12 = orange", () => {
    expect(evaluerObjectif(POSITION, m(10.9, 11, 12), MI).feu).toBe("ok");
    expect(evaluerObjectif(POSITION, m(12, 12, 12), MI).feu).toBe("attention");
  });
  it("donnée absente : indisponible, jamais vert", () => {
    expect(evaluerObjectif(CLICS, m(null, 1000, 1000), MI).feu).toBe("indisponible");
    expect(evaluerObjectif(CLICS, m(1200, 1100, null), MI).feu).toBe("indisponible");
  });
  it("cible absolue sans départ : comparée à la cible elle-même", () => {
    expect(evaluerObjectif(INDEX, m(85, 84, null), MI).feu).toBe("attention");
    expect(evaluerObjectif(INDEX, m(91, 90.9, null), MI).feu).toBe("ok");
  });
});

describe("phrase", () => {
  it("dit progresse / stagne / recule avec les chiffres, et indisponible sans comparaison", () => {
    expect(phraseTendance(CLICS, "progresse", 1100, 1000)).toMatch(/^Ça progresse/);
    expect(phraseTendance(CLICS, "stagne", 1000, 1000)).toMatch(/^Ça stagne/);
    expect(phraseTendance(CLICS, "recule", 900, 1000)).toMatch(/^Ça recule/);
    expect(phraseTendance(CLICS, "inconnue", null, 1000)).toMatch(/indisponible/);
  });
});
