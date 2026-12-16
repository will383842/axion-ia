import { describe, expect, it } from "vitest";

import { CODES_CONFORMES, estConforme, estEcart } from "../conformite";
import { ETATS_ATTENDUS } from "../familles";

describe("conformité d'une adresse de l'inventaire", () => {
  it("chaque état attendu a une entrée (aucun trou si un état est ajouté)", () => {
    expect(Object.keys(CODES_CONFORMES).sort()).toEqual([...ETATS_ATTENDUS].sort());
  });

  it("écart : Google contredit ce qu'on attend", () => {
    expect(estEcart("indexable", "noindex")).toBe(true);
    expect(estEcart("noindex_voulu", "indexe")).toBe(true);
    expect(estEcart("redirection", "introuvable_404")).toBe(true);
  });

  it("indexée malgré robots.txt : un écart, pas une conformité", () => {
    expect(estConforme("indexable", "indexe_bloque_robots")).toBe(false);
    expect(estEcart("indexable", "indexe_bloque_robots")).toBe(true);
  });

  it("jamais inspectée ou à classer : ni conforme ni écart (on ne sait pas)", () => {
    expect(estEcart("indexable", null)).toBe(false);
    expect(estEcart("a_classer", "indexe")).toBe(false);
    expect(estConforme("indexable", null)).toBe(false);
  });

  it("conforme : jamais en écart", () => {
    for (const [etat, codes] of Object.entries(CODES_CONFORMES)) {
      for (const code of codes) {
        expect(estConforme(etat, code)).toBe(true);
        expect(estEcart(etat, code)).toBe(false);
      }
    }
  });

  it("état inconnu : pas d'écart inventé", () => {
    expect(estEcart("inconnu", "indexe")).toBe(false);
  });
});
