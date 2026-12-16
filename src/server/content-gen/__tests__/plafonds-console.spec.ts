import { describe, it, expect } from "vitest";
import {
  appliqueBudget,
  appliqueGeneration,
  appliquePublication,
  resoudreBudgetJourUsd,
} from "../plafonds-console";
import { plafondJourUsd } from "../queue/plafond-jour";

const SANS = { publicationSansRelectureAutorisee: true };
const base = (o: Record<string, unknown> = {}) => ({
  genereBase: null,
  publieBase: null,
  budgetBase: null,
  politiques: SANS,
  env: {} as Record<string, string | undefined>,
  ...o,
});

describe("budget du jour : base > environnement > défaut", () => {
  it("rien saisi : comportement inchangé", () => {
    expect(plafondJourUsd({})).toBe(15);
    expect(plafondJourUsd({ CONTENT_GEN_PLAFOND_JOUR_USD: "7.5" })).toBe(7.5);
    expect(plafondJourUsd({ CONTENT_GEN_PLAFOND_JOUR_USD: "7.5" }, null)).toBe(7.5);
    expect(plafondJourUsd({}, 0)).toBe(15);
  });
  it("la base l'emporte, même plus haute que l'environnement", () => {
    expect(plafondJourUsd({ CONTENT_GEN_PLAFOND_JOUR_USD: "7.5" }, 40)).toBe(40);
    expect(resoudreBudgetJourUsd({}, 9).origine).toBe("base");
  });
  it("valeur de base aberrante ignorée", () => {
    expect(plafondJourUsd({ CONTENT_GEN_PLAFOND_JOUR_USD: "7.5" }, "abc")).toBe(7.5);
    expect(plafondJourUsd({}, -3)).toBe(15);
  });
  it("dit qui bride", () => {
    expect(appliqueBudget(base()).brideur).toMatch(/défaut/);
    expect(appliqueBudget(base({ env: { CONTENT_GEN_PLAFOND_JOUR_USD: "9" } })).brideur).toMatch(
      /environnement/,
    );
    expect(appliqueBudget(base({ budgetBase: 12 }))).toMatchObject({ valeur: 12 });
  });
});

describe("génération", () => {
  it("défaut 20 sans saisie, valeur de la base sinon", () => {
    expect(appliqueGeneration(base()).valeur).toBe(20);
    expect(appliqueGeneration(base({ genereBase: { maxPerDay: 12 } }))).toMatchObject({
      valeur: 12,
      brideur: expect.stringMatching(/votre réglage/),
    });
  });
  it("relecture obligatoire : bridé à 3 et le dit", () => {
    const r = appliqueGeneration(base({ genereBase: { maxPerDay: 12 }, politiques: {} }));
    expect(r.valeur).toBe(3);
    expect(r.brideur).toMatch(/relecture/);
  });
});

describe("publication : la plus basse gagne", () => {
  it("rien : montée en charge automatique", () => {
    expect(appliquePublication(base())).toMatchObject({ valeur: null });
  });
  it("environnement plus bas que la console", () => {
    const r = appliquePublication(base({ publieBase: 50, env: { MAX_PUBLISH_PER_DAY: "10" } }));
    expect(r.valeur).toBe(10);
    expect(r.brideur).toMatch(/environnement/);
  });
  it("le plafond de génération peut brider la publication", () => {
    const r = appliquePublication(base({ publieBase: 50, genereBase: { maxPerDay: 8 } }));
    expect(r.valeur).toBe(8);
    expect(r.brideur).toMatch(/générés/);
  });
  it("environnement non numérique ignoré", () => {
    expect(
      appliquePublication(base({ publieBase: 30, env: { MAX_PUBLISH_PER_DAY: "abc" } })).valeur,
    ).toBe(30);
  });
});
