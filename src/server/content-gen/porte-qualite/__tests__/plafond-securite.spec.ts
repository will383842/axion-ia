import { describe, expect, it, vi } from "vitest";
import {
  PLAFOND_SECURITE_PAR_DEFAUT,
  calculerPlafondSecurite,
  pasRelevementDepuisConfig,
  plafondDepuisCapGeneration,
  reglagePlafondDepuisConfig,
} from "../plafond-securite";
import { appliquerPointFinal, DRAPEAU_POINT_FINAL } from "../point-final";
import { corpsValide, REPONSE_DIRECTE } from "./fixtures";

const R = reglagePlafondDepuisConfig(null);

describe("plafond de sécurité = minimum de toutes les limites", () => {
  it("défaut bas, et la rampe existante ne le relève jamais", () => {
    expect(R.plafondJour).toBe(PLAFOND_SECURITE_PAR_DEFAUT);
    expect(calculerPlafondSecurite(R, [150, 300, 1000])).toEqual({ plafond: 3, limitant: "porte" });
  });
  it("un plafond existant plus bas l'emporte", () => {
    expect(
      calculerPlafondSecurite(reglagePlafondDepuisConfig({ plafondJour: 50 }), [20, null, 0]),
    ).toEqual({
      plafond: 20,
      limitant: "existant",
    });
  });
  it("capacité de relecture et coût (budget / coût par contenu)", () => {
    const base = { plafondJour: 50 };
    expect(
      calculerPlafondSecurite(
        reglagePlafondDepuisConfig({ ...base, capaciteRelectureJour: 4 }),
        [],
      ),
    ).toEqual({
      plafond: 4,
      limitant: "relecture",
    });
    expect(
      calculerPlafondSecurite(
        reglagePlafondDepuisConfig({ ...base, budgetJourUsd: 10, coutParContenuUsd: 3 }),
        [],
      ),
    ).toEqual({ plafond: 3, limitant: "cout" });
  });
  it("le plafond de la porte peut être 0 (pause) et une valeur illisible ne le relève pas", () => {
    expect(
      calculerPlafondSecurite(reglagePlafondDepuisConfig({ plafondJour: 0 }), []).plafond,
    ).toBe(0);
    expect(reglagePlafondDepuisConfig({ plafondJour: null }).plafondJour).toBe(
      PLAFOND_SECURITE_PAR_DEFAUT,
    );
    for (const v of ["0", "cent", -1, NaN, Infinity]) {
      expect(reglagePlafondDepuisConfig({ plafondJour: v }).plafondJour).toBe(0);
    }
  });
  it("daily_generation_cap { maxPerDay } entre dans le min()", () => {
    expect(plafondDepuisCapGeneration({ maxPerDay: 15 })).toBe(15);
    expect(plafondDepuisCapGeneration({ maxPerDay: "x" })).toBeNull();
    expect(plafondDepuisCapGeneration(null)).toBeNull();
    const r = reglagePlafondDepuisConfig({ plafondJour: 50 });
    expect(
      calculerPlafondSecurite(r, [plafondDepuisCapGeneration({ maxPerDay: 15 })]).plafond,
    ).toBe(15);
  });
});

describe("B17 branché sur le plafond (point final)", () => {
  const sortie = {
    title: "t",
    bodyHtml: corpsValide(),
    directAnswer: REPONSE_DIRECTE,
  };
  const env = { [DRAPEAU_POINT_FINAL]: "true" };
  const mk = (publie: number, plafond: number | null) => ({
    lireConfig: vi.fn(async () => null),
    ecrireVerdict: vi.fn(async () => undefined),
    maintenant: () => new Date("2026-11-28T10:00:00Z"),
    journal: vi.fn(),
    plafond: { plafondSecurite: async () => plafond, compterPublies: async () => publie },
  });
  it("plafond atteint : report sans verdict ; en dessous : la porte décide", async () => {
    const d = mk(3, 3);
    expect(
      (await appliquerPointFinal({ jobId: "j", contentType: "blog_article", sortie }, d, env))
        .action,
    ).toBe("reporter");
    expect(d.ecrireVerdict).not.toHaveBeenCalled();
    const d2 = mk(2, 3);
    expect(
      (await appliquerPointFinal({ jobId: "j", contentType: "blog_article", sortie }, d2, env))
        .action,
    ).not.toBe("reporter");
  });
  it("lecture du plafond en panne : report", async () => {
    const d = mk(0, 3);
    d.plafond.plafondSecurite = async () => Promise.reject(new Error("db"));
    expect(
      (await appliquerPointFinal({ jobId: "j", contentType: "blog_article", sortie }, d, env))
        .action,
    ).toBe("reporter");
  });
  it("drapeau éteint : le plafond n'est jamais lu", async () => {
    const d = mk(99, 1);
    const spy = vi.spyOn(d.plafond, "plafondSecurite");
    expect(
      (await appliquerPointFinal({ jobId: "j", contentType: "blog_article", sortie }, d, {}))
        .action,
    ).toBe("inerte");
    expect(spy).not.toHaveBeenCalled();
  });
});

describe("B1 — nombres écrits en texte, pas de relèvement réglable", () => {
  it('"100" se lit 100 (et non 0 = pause)', () => {
    expect(reglagePlafondDepuisConfig({ plafondJour: "100" }).plafondJour).toBe(100);
    expect(reglagePlafondDepuisConfig({ plafondJour: " 20 " }).plafondJour).toBe(20);
  });
  it("un texte illisible reste en pause (échec fermé), jamais un relèvement", () => {
    for (const v of ["cent", "", "-5", "1e3", "20 articles"]) {
      expect(reglagePlafondDepuisConfig({ plafondJour: v }).plafondJour).toBe(0);
    }
  });
  it("les autres réglages et le cap de génération lisent aussi le texte", () => {
    const r = reglagePlafondDepuisConfig({
      plafondJour: 100,
      capaciteRelectureJour: "15",
      budgetJourUsd: "10",
      coutParContenuUsd: "0.5",
    });
    expect(r.capaciteRelectureJour).toBe(15);
    expect(r.budgetJourUsd).toBe(10);
    expect(r.coutParContenuUsd).toBe(0.5);
    expect(plafondDepuisCapGeneration({ maxPerDay: "20" })).toBe(20);
  });
  it("plafond fixé explicitement à 20 : le plafond du jour vaut 20", () => {
    expect(
      calculerPlafondSecurite(reglagePlafondDepuisConfig({ plafondJour: "20" }), []).plafond,
    ).toBe(20);
  });
  it("pas de relèvement : défaut 1, texte lu, borné, illisible = 1", () => {
    expect(pasRelevementDepuisConfig({})).toBe(1);
    expect(pasRelevementDepuisConfig(null)).toBe(1);
    expect(pasRelevementDepuisConfig({ pasRelevement: 5 })).toBe(5);
    expect(pasRelevementDepuisConfig({ pasRelevement: "5" })).toBe(5);
    expect(pasRelevementDepuisConfig({ pasRelevement: 0 })).toBe(1);
    expect(pasRelevementDepuisConfig({ pasRelevement: "x" })).toBe(1);
    expect(pasRelevementDepuisConfig({ pasRelevement: 5000 })).toBe(100);
  });
});
