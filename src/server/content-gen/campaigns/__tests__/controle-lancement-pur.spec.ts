import { describe, expect, it } from "vitest";
import { controlerActivation } from "../controle-lancement-pur";

const ctx = (o: Partial<Parameters<typeof controlerActivation>[1]> = {}) => ({
  plafondGenerationJour: 5,
  dejaUtiliseJour: 0,
  budgetJour: { valeur: 15 as number | null, brideur: "test" },
  ...o,
});
const brouillon = (dailyArticles: number) => ({ status: "draft", dailyArticles });
const message = (r: ReturnType<typeof controlerActivation>): string => (r.ok ? "" : r.message);

describe("controlerActivation", () => {
  it("brouillon 3 par jour, plafond 5, budget 15 $ : accepté au rythme demandé", () => {
    expect(controlerActivation(brouillon(3), ctx())).toEqual({ ok: true, rythme: 3 });
  });

  it("plafond déjà pris par les autres : refus « épuisé »", () => {
    expect(message(controlerActivation(brouillon(1), ctx({ dejaUtiliseJour: 5 })))).toBe(
      "Le plafond commun de 5 par jour est déjà épuisé par les autres campagnes (5) : lancer le dépasserait. Gardez la campagne en brouillon, ou libérez du rythme.",
    );
  });

  it("5 par jour avec 2 restants : refus ; avec reduire : rythme 2", () => {
    const c = ctx({ dejaUtiliseJour: 3 });
    expect(message(controlerActivation(brouillon(5), c))).toBe(
      "Cette campagne demande 5 articles par jour, mais il n'en reste que 2 sur le plafond commun de 5. Mettez une autre campagne en pause, puis réessayez.",
    );
    expect(controlerActivation(brouillon(5), c, { reduire: true })).toEqual({
      ok: true,
      rythme: 2,
    });
  });

  it("programmée déjà comptée : pas comptée deux fois", () => {
    const c = ctx({ plafondGenerationJour: 3, dejaUtiliseJour: 3 });
    expect(controlerActivation({ status: "scheduled", dailyArticles: 3 }, c)).toEqual({
      ok: true,
      rythme: 3,
    });
  });

  it.each([null, 0, Number.NaN])("budget %s : refus, même avec reduire", (valeur) => {
    const c = ctx({ budgetJour: { valeur, brideur: "test" } });
    for (const reduire of [false, true]) {
      expect(message(controlerActivation(brouillon(3), c, { reduire }))).toContain(
        "Budget du jour non réglé",
      );
    }
  });

  it("budget 8 $ pour 3 par jour à 3 $ : refus ; 9 $ exactement : accepté", () => {
    const huit = ctx({ budgetJour: { valeur: 8, brideur: "test" } });
    expect(message(controlerActivation(brouillon(3), huit))).toContain("Budget du jour");
    const neuf = ctx({ budgetJour: { valeur: 9, brideur: "test" } });
    expect(controlerActivation(brouillon(3), neuf)).toEqual({ ok: true, rythme: 3 });
  });

  it("le coût maximal par contenu fourni est pris en compte", () => {
    const c = ctx({ coutMaxParContenuUsd: 4, budgetJour: { valeur: 11, brideur: "test" } });
    expect(controlerActivation(brouillon(3), c).ok).toBe(false);
    expect(controlerActivation(brouillon(3), c, { reduire: true })).toEqual({
      ok: true,
      rythme: 2,
    });
  });

  it("reduire : plafond 20, budget 15 $, coût 3 $, demandé 10 : rythme 5", () => {
    const c = ctx({ plafondGenerationJour: 20, coutMaxParContenuUsd: 3 });
    expect(controlerActivation(brouillon(10), c, { reduire: true })).toEqual({
      ok: true,
      rythme: 5,
    });
    expect(controlerActivation(brouillon(10), c).ok).toBe(false);
  });

  it("reduire : le budget déjà réservé par les autres compte", () => {
    const c = ctx({ plafondGenerationJour: 20, dejaUtiliseJour: 3 });
    expect(controlerActivation(brouillon(10), c, { reduire: true })).toEqual({
      ok: true,
      rythme: 2,
    });
  });

  it("reduire sans place : refus du plafond s'il est en cause, sinon celui du budget", () => {
    const plein = ctx({ dejaUtiliseJour: 5 });
    expect(message(controlerActivation(brouillon(2), plein, { reduire: true }))).toContain(
      "déjà épuisé",
    );
    const sansArgent = ctx({ dejaUtiliseJour: 2, budgetJour: { valeur: 7, brideur: "test" } });
    expect(message(controlerActivation(brouillon(2), sansArgent, { reduire: true }))).toContain(
      "Budget du jour",
    );
  });

  it("rythme absent ou nul : compte pour 1", () => {
    expect(controlerActivation(brouillon(0), ctx())).toEqual({ ok: true, rythme: 1 });
  });
});

describe("relectures du 28/12", () => {
  it("programmée à 0 par jour : rien n'est retranché (plafond 5, déjà 5, refus)", () => {
    const r = controlerActivation(
      { status: "scheduled", dailyArticles: 0 },
      ctx({ dejaUtiliseJour: 5 }),
    );
    expect(r.ok).toBe(false);
  });

  it("la campagne dépasse seule le plafond : dire de baisser son rythme", () => {
    for (const dejaUtiliseJour of [0, 2]) {
      const m = message(controlerActivation(brouillon(8), ctx({ dejaUtiliseJour })));
      expect(m).toContain("plus que le plafond commun de 5");
      expect(m).toContain("Baissez son rythme");
      expect(m).not.toContain("autre campagne en pause");
    }
  });
});
