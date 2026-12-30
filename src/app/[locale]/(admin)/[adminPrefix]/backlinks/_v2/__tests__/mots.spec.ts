import { describe, expect, it } from "vitest";

import { accorder, accorderAlerte, ditNombres, motCase, phraseGeste, phraseReponse } from "../mots";

const nb = (publies: number, programmes = 0, attente = 0) => ({
  publies,
  programmes,
  attente,
  brouillons: 0,
  aFaire: 0,
  aProuver: 0,
});

describe("accords", () => {
  it("met 0 et 1 au singulier", () => {
    expect([0, 1, 2].map((n) => accorder(n, "site", "sites"))).toEqual(["site", "site", "sites"]);
    expect(motCase("fait", 1)).toBe("Fait");
    expect(motCase("fait", 2)).toBe("Faits");
    expect(motCase("idee", 0)).toBe("Idée");
    expect(motCase("mis-de-cote", 3)).toBe("Mis de côté");
  });

  it("n'écrit que les nombres non nuls", () => {
    expect(ditNombres(nb(3, 2, 1))).toBe("3 publiés · 2 programmés · 1 en attente");
    expect(ditNombres(nb(1))).toBe("1 publié");
    expect(ditNombres(nb(0, 1))).toBe("1 programmé");
    expect(ditNombres(nb(0))).toBe("Rien de publié");
  });

  it("accorde une alerte qui commence par un nombre", () => {
    const texte = "%n article(s) programmé(s) alors qu'ils sont sortis";
    expect(accorderAlerte(texte.replace("%n", "1"))).toBe(
      "1 article programmé alors qu'il est sorti",
    );
    expect(accorderAlerte(texte.replace("%n", "2"))).toBe(
      "2 articles programmés alors qu'ils sont sortis",
    );
    expect(accorderAlerte("Fiche(s) à revoir")).toBe("Fiche(s) à revoir");
  });
});

describe("codes", () => {
  it("dit la phrase d'un code connu", () => {
    expect(phraseGeste("verifier-fiche")).toBe("Vérifier que la fiche est en ligne");
    expect(phraseReponse("compte-cree")).toBe("Compte créé");
  });

  it("donne la phrase neutre à un code inconnu, prototype compris", () => {
    for (const code of ["code-inconnu", "constructor", "__proto__", "toString"]) {
      expect(phraseGeste(code)).toBe("À regarder");
      expect(phraseReponse(code)).toBe("Message reçu");
    }
  });
});
