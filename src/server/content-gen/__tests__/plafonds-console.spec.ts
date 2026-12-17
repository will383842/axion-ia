import { describe, it, expect } from "vitest";
import {
  appliqueBudget,
  appliqueGeneration,
  appliquePublication,
  DRAPEAU_PORTE_QUALITE,
  resoudreBudgetJourUsd,
} from "../plafonds-console";
import { DRAPEAU_POINT_FINAL } from "../porte-qualite/point-final";
import { plafondPublicationFixe } from "@/server/queue/workers/plafond-publication-env";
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

describe("publication : ce que le worker applique", () => {
  it("rien : montée en charge automatique", () => {
    expect(appliquePublication(base())).toMatchObject({ valeur: null });
  });
  it("environnement plus bas que la console", () => {
    const r = appliquePublication(base({ publieBase: 50, env: { MAX_PUBLISH_PER_DAY: "10" } }));
    expect(r.valeur).toBe(10);
    expect(r.brideur).toMatch(/environnement/);
  });
  it("console plus basse que l'environnement : la console gagne (worker aligné)", () => {
    const r = appliquePublication(base({ publieBase: 5, env: { MAX_PUBLISH_PER_DAY: "50" } }));
    expect(r).toMatchObject({ valeur: 5, brideur: expect.stringMatching(/console/) });
    expect(plafondPublicationFixe(50, 5)).toBe(5);
    expect(plafondPublicationFixe(null, 0)).toBeNull();
    expect(plafondPublicationFixe(12, "abc")).toBe(12);
  });
  it("sans porte qualité, le plafond de génération ne bride pas la publication", () => {
    const r = appliquePublication(base({ publieBase: 50, genereBase: { maxPerDay: 8 } }));
    expect(r.valeur).toBe(50);
  });
  it("porte qualité active : son plafond (3 par défaut) bride et le dit", () => {
    const env = { [DRAPEAU_PORTE_QUALITE]: "true" };
    expect(appliquePublication(base({ publieBase: 50, env }))).toMatchObject({
      valeur: 3,
      brideur: expect.stringMatching(/porte qualité/),
    });
    const r = appliquePublication(
      base({
        publieBase: 50,
        genereBase: { maxPerDay: 8 },
        porteBase: { plafondJour: 100 },
        env,
      }),
    );
    expect(r).toMatchObject({ valeur: 8, brideur: expect.stringMatching(/générés/) });
  });
  it("le drapeau recopié est celui du point final", () => {
    expect(DRAPEAU_PORTE_QUALITE).toBe(DRAPEAU_POINT_FINAL);
  });
  it("environnement non numérique ignoré", () => {
    expect(
      appliquePublication(base({ publieBase: 30, env: { MAX_PUBLISH_PER_DAY: "abc" } })).valeur,
    ).toBe(30);
  });
});
