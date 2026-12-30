import { afterEach, describe, expect, it, vi } from "vitest";

import {
  CHAMPS_RAPPEL as C,
  LEURRE_RAPPEL,
  lireRepriseRappel,
  messageDuRappel,
  rappelActif,
  saisieDuRappel,
  validerRappel,
} from "../rappel";

const VALIDE = {
  [C.nom]: "  Camille   Test ",
  [C.entreprise]: "Atelier Test",
  [C.telephone]: "06 39 98 12 34",
  [C.moment]: "apres-midi",
};
function fd(o: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
}

afterEach(() => vi.unstubAllEnvs());

describe("On vous rappelle : module pur", () => {
  it("n'est allumé que par la valeur exacte « true »", () => {
    for (const v of ["", "false", "TRUE", "1", " true"]) {
      vi.stubEnv("APPEL_RAPPEL_ACTIF", v);
      expect(rappelActif()).toBe(false);
    }
    vi.stubEnv("APPEL_RAPPEL_ACTIF", "true");
    expect(rappelActif()).toBe(true);
  });

  it("normalise une saisie valable", () => {
    expect(validerRappel(fd(VALIDE))).toEqual({
      ok: true,
      demande: {
        nom: "Camille Test",
        entreprise: "Atelier Test",
        telephone: "+33639981234",
        moment: "apres-midi",
      },
    });
  });

  it("refuse chaque champ absent, un par un, et tous à la fois", () => {
    for (const champ of Object.values(C)) {
      const r = validerRappel(fd({ ...VALIDE, [champ]: "  " }));
      expect(r.ok ? [] : Object.keys(r.erreurs)).toEqual([champ]);
    }
    const vide = validerRappel(new FormData());
    expect(vide.ok ? [] : Object.keys(vide.erreurs).sort()).toEqual(Object.values(C).sort());
  });

  it("refuse un numéro impossible, un moment hors liste et des textes trop longs", () => {
    const essais: Array<[string, string]> = [
      [C.telephone, "12"],
      [C.moment, "minuit"],
      [C.nom, "a".repeat(81)],
      [C.entreprise, "a".repeat(121)],
    ];
    for (const [champ, valeur] of essais) {
      const r = validerRappel(fd({ ...VALIDE, [champ]: valeur }));
      expect(r.ok ? [] : Object.keys(r.erreurs)).toEqual([champ]);
    }
  });

  it("rend la saisie sans le leurre, bornée, et tolère un cookie illisible", () => {
    const s = saisieDuRappel(
      fd({ ...VALIDE, [LEURRE_RAPPEL]: "robot", [C.nom]: "é".repeat(5000) }),
    );
    expect(s).not.toHaveProperty(LEURRE_RAPPEL);
    expect(s[C.nom]).toHaveLength(120);
    for (const brut of [undefined, "", "{", "null", "3"])
      expect(lireRepriseRappel(brut)).toBeNull();
    expect(lireRepriseRappel('{"erreurs":[1],"valeurs":{"a":"b","c":4}}')).toEqual({
      erreurs: {},
      valeurs: { a: "b" },
    });
  });

  it("dit le moment choisi dans le message de la console", () => {
    expect(messageDuRappel("apres-midi")).toContain("après-midi");
  });
});

describe("On vous rappelle : une saisie qui imite une valeur chiffrée", () => {
  it.each([C.nom, C.entreprise])("%s : refusée", (champ) => {
    for (const v of ["enc:v1:x", "ENC:V2:x"]) {
      const r = validerRappel(fd({ ...VALIDE, [champ]: v }));
      expect(r.ok).toBe(false);
      if (!r.ok) expect(Object.keys(r.erreurs)).toHaveLength(1);
    }
  });
});
