/** Lot 39, PR 3 (a) — le format RÉEL de la version du contrat en base, et sa lecture par la clause. */
import { describe, expect, it } from "vitest";

import { CONTRAT_VERSION } from "../contrat-v2";
import {
  clauseEnVigueurPourContrat,
  peutDemanderSaPage,
  versionContratEffective,
  versionNumerique,
} from "../page-equipe-regles";

describe("format de la version de contrat", () => {
  it("la version écrite à la signature (CONTRAT_VERSION) est lue telle quelle", () => {
    expect(CONTRAT_VERSION).toMatch(/^\d+\.\d+$/); // « 2.8 », sans « v » : c'est ce que `signatureApporteur.version` reçoit
    expect(versionNumerique(CONTRAT_VERSION)).toEqual([2, 8]);
  });
  it.each([
    ["2.8", [2, 8]],
    ["2.9", [2, 9]],
    ["v2.8", [2, 8]],
    ["V2.10", [2, 10]],
    ["3", [3, 0]],
    [" 2.9 ", [2, 9]],
    ["2.9.1", [2, 9]],
  ])("« %s » est lue", (v, attendu) => {
    expect(versionNumerique(v)).toEqual(attendu);
  });
  it.each(["", "2.x", "2.8-beta", "2..8", "v", "abc", "2.8 bis"])("« %s » est refusée", (v) => {
    expect(versionNumerique(v)).toBeNull();
  });
  it("2.10 est plus récente que 2.9 (comparaison en nombres)", () => {
    expect(clauseEnVigueurPourContrat("2.10", true)).toBe(true);
    expect(clauseEnVigueurPourContrat("v2.9", true)).toBe(true);
    expect(clauseEnVigueurPourContrat("2.8", true)).toBe(false);
  });
  it("la clause reste éteinte par défaut, quelle que soit la version", () => {
    expect(clauseEnVigueurPourContrat("3.0")).toBe(false);
    expect(
      peutDemanderSaPage({
        statut: "signe",
        versionContrat: "2.9",
        restreint: false,
        retireDuReseau: false,
      }),
    ).toBe(false);
  });
});

describe("version effective (signature + avenant enregistré)", () => {
  it("prend la plus récente", () => {
    expect(versionContratEffective("2.8", "2.9")).toBe("2.9");
    expect(versionContratEffective("2.10", "2.9")).toBe("2.10");
    expect(versionContratEffective("v2.8", null)).toBe("v2.8");
  });
  it("vide si rien de lisible (signature d'avant le 07/10)", () => {
    expect(versionContratEffective(undefined, null)).toBe("");
    expect(versionContratEffective("n'importe quoi", "")).toBe("");
  });
});
