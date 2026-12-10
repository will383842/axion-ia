import { describe, expect, it, vi } from "vitest";
import { coutRetenu, lireSortieCli, recalculer } from "../decider";

describe("coutRetenu — max(déclaré, recalculé), on compte large", () => {
  it("déclaré 10 / recalculé 12 ⇒ 12", () => {
    expect(coutRetenu({ declare: 10, recalcule: 12, reserve: 27.5 })).toMatchObject({
      cout: 12,
      depassement: false,
    });
  });
  it("déclaré 12 / recalculé 10 ⇒ 12", () => {
    expect(coutRetenu({ declare: 12, recalcule: 10, reserve: 27.5 }).cout).toBe(12);
  });
  it("écart de plus de 5 % ⇒ alerte ecart_declare_recalcule ; moins ⇒ aucune", () => {
    expect(coutRetenu({ declare: 10, recalcule: 12, reserve: 30 }).alerte).toBe(
      "ecart_declare_recalcule",
    );
    expect(coutRetenu({ declare: 10, recalcule: 10.4, reserve: 30 }).alerte).toBeNull();
  });
  it("réel > réservé ⇒ depassement, la ligne garde le réel", () => {
    expect(coutRetenu({ declare: 28.6, recalcule: null, reserve: 27.5 })).toMatchObject({
      cout: 28.6,
      depassement: true,
    });
  });
  it("modèle sans prix (recalcul null) ⇒ on garde le déclaré + modele_sans_prix", () => {
    expect(
      coutRetenu({ declare: 9, recalcule: null, reserve: 27.5, modeleSansPrix: true }),
    ).toMatchObject({ cout: 9, alerte: "modele_sans_prix" });
  });
  it("sortie du CLI illisible ⇒ cout = réservé (on compte large) + sortie_illisible", () => {
    expect(coutRetenu({ declare: null, recalcule: null, reserve: 27.5 })).toEqual({
      cout: 27.5,
      depassement: false,
      alerte: "sortie_illisible",
    });
  });
  it("déclaré illisible, recalcul sous la réservation ⇒ on garde la RÉSERVATION (compte large)", () => {
    expect(coutRetenu({ declare: null, recalcule: 1, reserve: 27.5 })).toMatchObject({
      cout: 27.5,
      depassement: false,
      alerte: "sortie_illisible",
    });
  });
  it("déclaré illisible, recalcul au-dessus de la réservation ⇒ le recalcul (dépassement)", () => {
    expect(coutRetenu({ declare: null, recalcule: 30, reserve: 27.5 })).toMatchObject({
      cout: 30,
      depassement: true,
      alerte: "sortie_illisible",
    });
  });
  it("coût négatif, NaN ou infini ⇒ traité comme illisible", () => {
    expect(coutRetenu({ declare: -3, recalcule: null, reserve: 20 }).cout).toBe(20);
    expect(coutRetenu({ declare: Number.NaN, recalcule: null, reserve: 20 }).cout).toBe(20);
    expect(
      coutRetenu({ declare: Number.POSITIVE_INFINITY, recalcule: null, reserve: 20 }).cout,
    ).toBe(20);
  });
});

describe("lireSortieCli — tolérante et bornée", () => {
  it("lit total_cost_usd et modelUsage", () => {
    const s = lireSortieCli({
      total_cost_usd: 1.5,
      modelUsage: {
        "claude-opus-5-5": {
          inputTokens: 10,
          outputTokens: 20,
          cacheCreationInputTokens: 30,
          cacheReadInputTokens: 40,
          costUSD: 1.5,
        },
      },
    });
    expect(s.declare).toBe(1.5);
    expect(s.modeles["claude-opus-5-5"]).toEqual({ e: 10, s: 20, ce: 30, cl: 40, usd: 1.5 });
    expect(s.totaux).toEqual({ e: 10, s: 20, ce: 30, cl: 40 });
  });
  it.each([null, undefined, "x", 12, [], { total_cost_usd: "abc" }])(
    "illisible %j ⇒ declare null",
    (v) => {
      const s = lireSortieCli(v);
      expect(s.declare).toBeNull();
      expect(s.modeles).toEqual({});
    },
  );
  it("plus de 10 modèles : seuls 10 sont gardés ; valeurs négatives ou non finies ignorées", () => {
    const mu: Record<string, unknown> = {};
    for (let i = 0; i < 15; i++) mu[`m${i}`] = { inputTokens: 1, outputTokens: -4 };
    const s = lireSortieCli({ total_cost_usd: 1, modelUsage: mu });
    expect(Object.keys(s.modeles)).toHaveLength(10);
    expect(s.modeles["m0"]).toMatchObject({ e: 1, s: 0 });
  });
  it("la forme stockée reste bornée à 4 Ko", () => {
    const mu: Record<string, unknown> = {};
    for (let i = 0; i < 10; i++) mu[`m${"x".repeat(300)}${i}`] = { inputTokens: 1 };
    expect(
      JSON.stringify(lireSortieCli({ total_cost_usd: 1, modelUsage: mu }).modeles).length,
    ).toBeLessThanOrEqual(4096);
  });
});

describe("recalculer — la grille n'est JAMAIS appelée pour un modèle hors liste", () => {
  it("modèle inconnu ⇒ recalcul null et computeCost non appelé", () => {
    const calcul = vi.fn(() => 1);
    const r = recalculer(
      { "modele-inconnu": { e: 1000, s: 1000, ce: 0, cl: 0 } },
      { connu: () => false, calcul },
    );
    expect(r).toEqual({ usd: null, sansPrix: true });
    expect(calcul).not.toHaveBeenCalled();
  });
  it("tous connus ⇒ somme ; un seul inconnu ⇒ recalcul null (on ne devine pas)", () => {
    const calcul = vi.fn(() => 2);
    const grille = { connu: (m: string) => m !== "inconnu", calcul };
    expect(
      recalculer({ a: { e: 1, s: 1, ce: 0, cl: 0 }, b: { e: 1, s: 1, ce: 0, cl: 0 } }, grille),
    ).toEqual({
      usd: 4,
      sansPrix: false,
    });
    expect(
      recalculer({ a: { e: 1, s: 1, ce: 0, cl: 0 }, inconnu: { e: 1, s: 1, ce: 0, cl: 0 } }, grille)
        .usd,
    ).toBeNull();
  });
  it("aucun modèle rapporté ⇒ recalcul null sans alerte de prix", () => {
    expect(recalculer({}, { connu: () => true, calcul: () => 1 })).toEqual({
      usd: null,
      sansPrix: false,
    });
  });
});
