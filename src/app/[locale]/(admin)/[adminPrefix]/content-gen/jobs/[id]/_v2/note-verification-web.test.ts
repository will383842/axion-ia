import { describe, expect, it } from "vitest";
import { libelleVerdict, lireNoteVerificationWeb } from "./note-verification-web";

const fait = (statut: string, affirmation: string, sources: unknown[] = []) => ({
  affirmation,
  statut,
  note: "note",
  sources,
});

describe("lireNoteVerificationWeb", () => {
  it("sans note : rien", () => {
    expect(lireNoteVerificationWeb(null)).toBeNull();
    expect(lireNoteVerificationWeb({ title: "x" })).toBeNull();
  });
  it("forme abîmée : rien, sans erreur", () => {
    for (const verificationWeb of ["x", [], { statut: "autre" }, { statut: "complete" }]) {
      expect(lireNoteVerificationWeb({ verificationWeb })).toBeNull();
    }
  });
  it("compte par verdict, contredits d'abord", () => {
    const n = lireNoteVerificationWeb({
      verificationWeb: {
        statut: "partielle",
        raison: "r",
        texteReecrit: true,
        verdicts: [
          fait("verifiee", "a"),
          fait("non-verifiee", "b"),
          fait("refutee", "c"),
          null,
          fait("inconnu", "d"),
        ],
      },
    });
    expect(n).toMatchObject({
      etat: "Partielle",
      raison: "r",
      confirmes: 1,
      contredits: 1,
      sansPreuve: 1,
      texteReecrit: true,
    });
    expect(n?.faits.map((f) => f.affirmation)).toEqual(["c", "b", "a"]);
  });
  it("verdicts d'une version précédente : listés à part, jamais dans les compteurs", () => {
    const n = lireNoteVerificationWeb({
      verificationWeb: {
        statut: "partielle",
        verdicts: [fait("verifiee", "neuf")],
        verdictsAnterieurs: [fait("refutee", "ancien"), null],
      },
    });
    expect(n).toMatchObject({ confirmes: 1, contredits: 0 });
    expect(n?.faitsAnterieurs.map((f) => f.affirmation)).toEqual(["ancien"]);
  });
  it("lien non http écarté", () => {
    const sources = ["https://a.fr/x", "javascript:alert(1)", "data:text/html,x", "pas un lien", 3];
    const n = lireNoteVerificationWeb({
      verificationWeb: { statut: "complete", verdicts: [fait("verifiee", "a", sources)] },
    });
    expect(n?.faits[0]?.sources).toEqual(["https://a.fr/x"]);
  });
  it("adresse citée deux fois : une seule", () => {
    const n = lireNoteVerificationWeb({
      verificationWeb: {
        statut: "complete",
        verdicts: [fait("verifiee", "a", ["https://a.fr/x", "https://a.fr/x"])],
      },
    });
    expect(n?.faits[0]?.sources).toEqual(["https://a.fr/x"]);
  });
  it("contredit sans source : le libellé le dit", () => {
    expect(libelleVerdict({ statut: "refutee", sources: [] })).toBe("Contredit sans source");
    expect(libelleVerdict({ statut: "refutee", sources: ["https://a.fr"] })).toBe("Contredit");
    expect(libelleVerdict({ statut: "verifiee", sources: [] })).toBe("Confirmé");
  });
  it("abandon payé : état « Non faite » avec sa raison", () => {
    expect(lireNoteVerificationWeb({ verificationWebAbandonnee: "réseau" })).toMatchObject({
      etat: "Non faite",
      raison: "réseau",
      faits: [],
    });
  });
});
