import { describe, expect, it } from "vitest";

import { ETAT_APPEL_CLOSE_AUTRE } from "@/features/apporteurs-reseau/cloture-autre-declaration";

import { construireAppel, type EntreeAppel } from "../appel/construire-appel";

const MAINTENANT = new Date("2026-12-21T11:00:00Z");
const COORD: EntreeAppel["coordonnees"] = {
  entreprise: "E",
  contact: "N",
  ville: "V",
  telephone: "0600000000",
  email: "a@b.invalid",
  message: null,
};

function entree(o: Partial<EntreeAppel>): EntreeAppel {
  return {
    regime: "appel_v4",
    appelEtat: "option",
    appelPrisAt: new Date("2026-12-21T10:00:00Z"),
    appelJusquAt: new Date("2026-12-21T12:00:00Z"),
    appelProlongations: 0,
    appelContactId: null,
    repriseAt: null,
    test: false,
    coordonnees: COORD,
    faits: null,
    ...o,
  };
}

describe("demande close par la déclaration d'un autre apporteur", () => {
  it("option close : « plus_disponible », sans coordonnées", () => {
    const a = construireAppel(
      entree({ appelEtat: ETAT_APPEL_CLOSE_AUTRE, repriseAt: new Date("2026-12-21T10:30:00Z") }),
      MAINTENANT,
    );
    expect(a?.etat).toBe("plus_disponible");
    expect(a?.coordonnees).toBeNull();
  });
  it("proposition close (jamais prise) : « plus_disponible »", () => {
    const a = construireAppel(
      entree({
        appelEtat: ETAT_APPEL_CLOSE_AUTRE,
        appelPrisAt: null,
        appelProlongations: null,
        appelJusquAt: null,
        repriseAt: new Date("2026-12-21T10:30:00Z"),
      }),
      MAINTENANT,
    );
    expect(a?.etat).toBe("plus_disponible");
  });
  it("une autre reprise reste « reprise_equipe » (comportement inchangé)", () => {
    const a = construireAppel(
      entree({ appelEtat: "echue", repriseAt: new Date("2026-12-21T12:00:00Z") }),
      MAINTENANT,
    );
    expect(a?.etat).toBe("reprise_equipe");
  });
  it("l'état terminal tient dans la colonne (16 caractères)", () => {
    expect(ETAT_APPEL_CLOSE_AUTRE.length).toBeLessThanOrEqual(16);
  });
});
