// @vitest-environment node

/**
 * L'outil `texte-identique` : identique à lui-même, sensible à une vraie différence, indifférent aux
 * seuls écarts de la liste fermée (le pied paginé).
 */

import React from "react";
import { describe, expect, it } from "vitest";
import {
  ECARTS_PERMIS,
  comparerTexteIdentique,
  exigerTexteIdentique,
  sansEcartsPermis,
} from "./texte-identique";

const t = (...enfants: React.ReactNode[]): React.ReactElement =>
  React.createElement("TEXT", null, ...enfants);

describe("texte-identique", () => {
  it("deux textes égaux, aux espaces près, sont identiques", () => {
    expect(
      comparerTexteIdentique(t("Article  1", "\n", "Objet"), t("Article 1 Objet")).identique,
    ).toBe(true);
  });

  it("un mot changé est vu, et la première différence est nommée", () => {
    const r = comparerTexteIdentique(t("Total TTC 100"), t("Total HT 100"));
    expect(r.identique).toBe(false);
    expect(r.premiereDifference).toContain("TTC");
    expect(() => exigerTexteIdentique(t("Total TTC 100"), t("Total HT 100"))).toThrow(
      /non identique/,
    );
  });

  it("la liste fermée ne contient que le pied", () => {
    expect(ECARTS_PERMIS.map((e) => e.nom).join(" | ")).toMatch(
      /^pied paginé v2027.*\| pagination seule/,
    );
    expect(ECARTS_PERMIS).toHaveLength(2);
  });

  it("le pied paginé de la v2027 est un écart permis", () => {
    expect(
      comparerTexteIdentique(
        t("Corps", "Page 1 / 3"),
        t("Corps", "Axion-IA.com · AXION IA SAS · Page 1 / 3"),
      ).identique,
    ).toBe(true);
    expect(sansEcartsPermis("Corps Axion-IA.com · AXION IA SAS · Page 2 / 9")).toBe("Corps");
  });

  it("deux textes vides ne prouvent rien : l'outil jette", () => {
    expect(() => exigerTexteIdentique(t(""), t(""))).toThrow(/vide/);
  });
});
