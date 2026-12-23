/** Lot L4 (conception § 6, test 8) : aucun plafond n'est relevé par le branchement. */
import { describe, expect, it } from "vitest";
import { PLAFOND_COUT_USD, MAX_REECRITURES } from "../contrat-porte";
import { FILE_RELECTURE_MAX, SUJETS_PAR_JOUR_MAX } from "../journee";
import {
  MAX_REECRITURES as MAX_REECRITURES_ROLES,
  PLAFOND_COUT_CONTENU_USD,
  PLAFOND_ROLE_USD,
} from "../roles/commun";
import { CONTENUS_API_PAR_JOUR_MAX } from "./execution-io";

describe("plafonds figés", () => {
  it("coût, réécritures, rythme et file : valeurs de la conception", () => {
    expect(PLAFOND_COUT_CONTENU_USD).toBe(3);
    expect(PLAFOND_COUT_USD).toBe(1.5);
    expect(MAX_REECRITURES).toBe(1);
    expect(MAX_REECRITURES_ROLES).toBe(1);
    expect(SUJETS_PAR_JOUR_MAX).toBe(3);
    expect(FILE_RELECTURE_MAX).toBe(10);
    expect(PLAFOND_ROLE_USD).toEqual({
      chercheur: 0.15,
      strateg: 0.9,
      collecteur: 1.0,
      redacteur: 0.9,
      expert: 0.6,
      verificateur: 0.8,
      editeur: 0.4,
      alt: 0.02,
    });
  });
  it("la voie API est à 2 par jour (décision du propriétaire), sous la limite de journee.ts", () => {
    expect(CONTENUS_API_PAR_JOUR_MAX).toBe(2);
    expect(CONTENUS_API_PAR_JOUR_MAX).toBeLessThanOrEqual(SUJETS_PAR_JOUR_MAX);
  });
});
