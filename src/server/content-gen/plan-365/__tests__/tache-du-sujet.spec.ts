import { describe, expect, it } from "vitest";
import { tacheDuSujet } from "../plan-365";
import type { SujetPlan365 } from "../types";

const sujet = (p: Partial<SujetPlan365>): SujetPlan365 =>
  ({
    n: 1,
    jourCible: "2027-01-01",
    id: "X",
    question: "",
    motCle: "",
    intention: "information",
    modele: "",
    cta: "diagnostic",
    cible: "PME",
    secteurSlug: "comptabilite_finance",
    activiteSlug: null,
    titreDate: false,
    ...p,
  }) as SujetPlan365;

describe("tacheDuSujet", () => {
  it("retrouve le libellé quand ses mots longs figurent dans le sujet", () => {
    expect(
      tacheDuSujet(
        sujet({
          question: "Comment faire le rapprochement bancaire plus vite ?",
          motCle: "rapprochement bancaire",
        }),
      ),
    ).toBe("Rapprochement bancaire");
  });
  it("accents et casse ignorés", () => {
    expect(
      tacheDuSujet(
        sujet({ question: "Relances d'honoraires impayés", motCle: "HONORAIRES impayes" }),
      ),
    ).toBe("Relances d'honoraires impayés");
  });
  it("null sans correspondance, sans secteur, ou secteur inconnu", () => {
    expect(tacheDuSujet(sujet({ question: "Autre chose", motCle: "rien" }))).toBeNull();
    expect(
      tacheDuSujet(sujet({ secteurSlug: null, question: "rapprochement bancaire" })),
    ).toBeNull();
    expect(
      tacheDuSujet(sujet({ secteurSlug: "inconnu", question: "rapprochement bancaire" })),
    ).toBeNull();
  });
});
