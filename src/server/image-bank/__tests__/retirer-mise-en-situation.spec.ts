import { describe, expect, it } from "vitest";
import {
  SLUGS_CONCERNES,
  analyserArguments,
  nettoyerErreur,
  retirerPrefixe,
} from "../../../../prisma/seeds/image-bank/retirer-mise-en-situation.logic";

describe("retirerPrefixe", () => {
  it("retire le préfixe et remet la majuscule", () => {
    expect(retirerPrefixe("Mise en situation : un échange à l'atelier.")).toEqual({
      etat: "retiree",
      legende: "Un échange à l'atelier.",
    });
  });
  it("insensible à la casse et aux espaces", () => {
    expect(retirerPrefixe("  MISE EN SITUATION:   lire le plan")).toEqual({
      etat: "retiree",
      legende: "Lire le plan",
    });
  });
  it("légende sans préfixe inchangée, et idempotent", () => {
    const l = "Un échange à l'atelier.";
    expect(retirerPrefixe(l)).toEqual({ etat: "inchangee", legende: l });
    const une = retirerPrefixe("Mise en situation : un test.");
    if (une.etat !== "retiree") throw new Error("attendu retiree");
    expect(retirerPrefixe(une.legende).etat).toBe("inchangee");
  });
  it("ne touche pas une mention au milieu du texte", () => {
    const l = "Une mise en situation à l'atelier.";
    expect(retirerPrefixe(l).etat).toBe("inchangee");
  });
  it("légende vide après retrait", () => {
    expect(retirerPrefixe("Mise en situation :  ").etat).toBe("vide");
  });
});

describe("arguments, slugs, erreurs", () => {
  it("essai à blanc par défaut", () => {
    expect(analyserArguments([])).toEqual({ ecrire: false });
    expect(analyserArguments(["--ecrire"])).toEqual({ ecrire: true });
    expect(() => analyserArguments(["--x"])).toThrow();
  });
  it("7 slugs distincts", () => {
    expect(new Set(SLUGS_CONCERNES).size).toBe(7);
  });
  it("erreur réduite", () => {
    const e = Object.assign(new Error("a".repeat(500) + "\nsecret"), { code: "P2002" });
    const s = nettoyerErreur(e);
    expect(s).toContain("P2002");
    expect(s).not.toContain("secret");
    expect(s.length).toBeLessThan(260);
  });
});
