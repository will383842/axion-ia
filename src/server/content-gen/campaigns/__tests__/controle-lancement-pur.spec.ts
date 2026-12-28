import { describe, expect, it } from "vitest";
import { controlerActivation } from "../controle-lancement-pur";

const ctx = (o: Partial<Parameters<typeof controlerActivation>[1]> = {}) => ({
  plafondGenerationJour: 5,
  dejaUtiliseJour: 0,
  budgetJour: { valeur: 15 as number | null, brideur: "test" },
  ...o,
});
const campagne = (status: string, dailyArticles: number) => ({
  status,
  dailyArticles,
  totalTargetCount: 1,
  generatedCount: 0,
  nonEcrits: 0,
  durationMode: "fixed",
});
const brouillon = (dailyArticles: number) => campagne("draft", dailyArticles);
const alerte = (r: ReturnType<typeof controlerActivation>): string =>
  r.ok ? (r.avertissement?.phrases.join(" ") ?? "") : "";
const message = (r: ReturnType<typeof controlerActivation>): string => (r.ok ? "" : r.message);

describe("controlerActivation", () => {
  it("brouillon 3 par jour, plafond 5, budget 15 $ : accepté au rythme demandé", () => {
    expect(controlerActivation(brouillon(3), ctx())).toMatchObject({ ok: true, rythme: 3 });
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
    expect(controlerActivation(brouillon(5), c, { reduire: true })).toMatchObject({
      ok: true,
      rythme: 2,
    });
  });

  it("programmée déjà comptée : pas comptée deux fois", () => {
    const c = ctx({ plafondGenerationJour: 3, dejaUtiliseJour: 3 });
    expect(controlerActivation(campagne("scheduled", 3), c)).toMatchObject({
      ok: true,
      rythme: 3,
    });
  });

  it.each([null, 0, Number.NaN])("budget %s : jamais de refus, à confirmer", (valeur) => {
    const c = ctx({ budgetJour: { valeur, brideur: "test" } });
    for (const reduire of [false, true]) {
      const r = controlerActivation(brouillon(3), c, { reduire });
      expect(r).toMatchObject({ ok: true, rythme: 3 });
      expect(alerte(r)).toContain("Budget du jour non réglé");
    }
  });

  it("budget dépassé : avertit, ne refuse pas et ne réduit pas le rythme", () => {
    const huit = ctx({ budgetJour: { valeur: 8, brideur: "test" } });
    for (const reduire of [false, true]) {
      const r = controlerActivation(brouillon(3), huit, { reduire });
      expect(r).toMatchObject({ ok: true, rythme: 3 });
      expect(alerte(r)).toContain("Montant maximal : 3 $.");
      expect(alerte(r)).toContain("Budget restant aujourd'hui : 8 $.");
    }
  });

  it("dans le budget : rien à confirmer", () => {
    expect(controlerActivation(brouillon(3), ctx())).toEqual({
      ok: true,
      rythme: 3,
      autres: 0,
      avertissement: null,
    });
  });

  it("montant maximal au-dessus du reste du jour (dépense déjà faite) ou du mois", () => {
    const dix = { ...brouillon(1), totalTargetCount: 4 };
    expect(alerte(controlerActivation(dix, ctx({ depenseJourUsd: 5 })))).toContain(
      "Budget restant aujourd'hui : 10 $.",
    );
    expect(alerte(controlerActivation(dix, ctx({ resteMoisUsd: 11 })))).toContain(
      "Budget restant ce mois : 11 $.",
    );
    expect(controlerActivation(dix, ctx({ resteMoisUsd: 12 }))).toMatchObject({
      avertissement: null,
    });
  });

  it("registre illisible ou campagne sans limite : à confirmer", () => {
    expect(alerte(controlerActivation(brouillon(1), ctx({ depenseJourUsd: null })))).toContain(
      "non connu",
    );
    const sansLimite = { ...brouillon(1), durationMode: "unlimited" };
    expect(alerte(controlerActivation(sansLimite, ctx()))).toContain("Montant maximal : aucun");
  });

  it("rythme absent ou nul : compte pour 1", () => {
    expect(controlerActivation(brouillon(0), ctx())).toMatchObject({ ok: true, rythme: 1 });
  });
});

describe("relectures du 28/12", () => {
  it("programmée à 0 par jour : rien n'est retranché (plafond 5, déjà 5, refus)", () => {
    const r = controlerActivation(campagne("scheduled", 0), ctx({ dejaUtiliseJour: 5 }));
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
