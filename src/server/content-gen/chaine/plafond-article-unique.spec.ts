import { describe, expect, it } from "vitest";
import { MAX_REECRITURES as MAX_PORTE, PLAFOND_COUT_USD } from "./contrat-porte";
import {
  MAX_REECRITURES,
  MAX_REECRITURES_FORME,
  PLAFOND_COUT_ARTICLE_USD,
  PLAFOND_COUT_CONTENU_USD,
} from "./roles/commun";

describe("C44 : plafonds de la chaîne souple", () => {
  it("une seule valeur de plafond par article, la même côté porte (module pur) et côté rôles", () => {
    expect(PLAFOND_COUT_ARTICLE_USD).toBe(1.5);
    expect(PLAFOND_COUT_USD).toBe(PLAFOND_COUT_ARTICLE_USD);
    expect(PLAFOND_COUT_ARTICLE_USD).toBeLessThanOrEqual(PLAFOND_COUT_CONTENU_USD);
  });
  it("0 réécriture de forme, 1 réécriture de fond, identiques côté porte et côté rôles", () => {
    expect(MAX_REECRITURES_FORME).toBe(0);
    expect(MAX_REECRITURES).toBe(1);
    expect(MAX_PORTE).toBe(MAX_REECRITURES);
  });
});
