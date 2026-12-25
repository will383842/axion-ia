import { describe, expect, it } from "vitest";
import { separerBarrieres, type BarriereRelecture } from "../barrieres-publication";
import { classerFondForme, tousForme } from "../../chaine/fond-forme";

const b = (code: BarriereRelecture["code"]): BarriereRelecture => ({ code, libelle: code });

describe("C44 lot 2 : barrières en deux listes", () => {
  it("la forme avertit, le fond bloque", () => {
    const r = separerBarrieres([
      b("moins-de-850-mots"),
      b("h2-hors-plan"),
      b("accroche-trop-proche"),
      b("lisibilite-v2"),
      b("sortie-tronquee"),
      b("aucun-fait-de-base"),
      b("soft-404"),
      b("fact-check-claude"),
    ]);
    expect(r.avertissements.map((x) => x.code)).toEqual([
      "moins-de-850-mots",
      "h2-hors-plan",
      "accroche-trop-proche",
      "lisibilite-v2",
    ]);
    expect(r.bloquantes.map((x) => x.code)).toEqual([
      "sortie-tronquee",
      "aucun-fait-de-base",
      "soft-404",
      "fact-check-claude",
    ]);
  });
});

describe("fond-forme", () => {
  it("classe", () => {
    expect(classerFondForme("chiffre_sans_source")).toBe("fond");
    expect(classerFondForme("meta-titre-marque")).toBe("fond");
    expect(classerFondForme("meta-description-longueur")).toBe("forme");
    expect(tousForme(["h2-hors-bornes", "residu-markdown"])).toBe(true);
    expect(tousForme(["h2-hors-bornes", "texte_cache"])).toBe(false);
  });
});
