import { describe, expect, it } from "vitest";

import { vueCarteAppel } from "../appel-vue";
import { lireResultat, resultatPourCarte } from "../lecture-resultat";
import { CAS_APPEL, MAINTENANT } from "./demo/cas-appel";

const ID = "11111111-1111-4111-8111-111111111111";
const AUTRE = "33333333-3333-4333-8333-333333333333";

describe("lireResultat", () => {
  it("lit fait et refus connus avec la demande", () => {
    expect(lireResultat({ fait: "pris", demande: ID })).toEqual({
      demandeId: ID,
      resultat: { fait: "pris" },
    });
    expect(lireResultat({ refus: "saisie", demande: ID })).toEqual({
      demandeId: ID,
      resultat: { refus: "saisie" },
    });
  });
  it("lit le refus « debit » (trop de clics) propre à la page", () => {
    expect(lireResultat({ refus: "debit", demande: ID })).toEqual({
      demandeId: ID,
      resultat: { refus: "debit" },
    });
  });
  it.each([
    [{ fait: "inconnu", demande: ID }],
    [{ fait: ["pris", "essai"], demande: ID }],
    [{ fait: "toString", demande: ID }],
    [{ refus: "toString", demande: ID }],
    [{ fait: "pris", refus: "saisie", demande: ID }],
    [{ fait: "pris" }],
    [{ fait: "pris", demande: "pas-uuid" }],
    [{ fait: "pris", demande: [ID] }],
    [{}],
    [null],
    [undefined],
  ])("ignore %j", (p) => {
    expect(lireResultat(p as never)).toBeNull();
  });
  it("ne lit pas un membre hérité", () => {
    expect(lireResultat(Object.create({ fait: "pris", demande: ID }))).toBeNull();
  });
});

describe("resultatPourCarte", () => {
  const cas = Object.values(CAS_APPEL);
  const vuePrise = () => {
    for (const c of cas) {
      const v = vueCarteAppel(c as never, MAINTENANT, true);
      if (v.etat === "pris") return v;
    }
    throw new Error("aucun cas « pris »");
  };
  it("affiche sur la bonne demande si cohérent", () => {
    const lu = lireResultat({ fait: "pris", demande: ID });
    expect(resultatPourCarte(lu, ID, vuePrise())).toEqual({ fait: "pris" });
  });
  it("rien sur une autre demande", () => {
    expect(
      resultatPourCarte(lireResultat({ fait: "pris", demande: ID }), AUTRE, vuePrise()),
    ).toBeNull();
  });
  it("rien si incohérent avec l'état lu", () => {
    expect(
      resultatPourCarte(lireResultat({ fait: "contact", demande: ID }), ID, vuePrise()),
    ).toBeNull();
  });
  it("rien sans résultat", () => {
    expect(resultatPourCarte(null, ID, vuePrise())).toBeNull();
  });
});
