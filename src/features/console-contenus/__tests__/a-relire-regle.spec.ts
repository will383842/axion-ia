// F162 : UNE règle pour « à relire », partagée par la pastille, la liste et la fiche.
// Cause du défaut : `approveReview` n'écrit que `reviewQueue.status = "approved"` ; le `job.status`
// reste `needs_review` jusqu'au passage (asynchrone) du worker de publication. La liste et le compteur
// lisaient le job seul, la fiche lisait la revue : une fiche approuvée restait « prête à relire ».
import { describe, expect, it } from "vitest";
import { estARelire, filtreARelire } from "../compteurs-donnees";

describe("estARelire (règle pure)", () => {
  it("job needs_review sans ligne de relecture : pas à relire (aucune action possible)", () => {
    expect(estARelire({ jobStatus: "needs_review", reviewStatus: null })).toBe(false);
  });
  it("job needs_review, relecture en attente : à relire", () => {
    expect(estARelire({ jobStatus: "needs_review", reviewStatus: "pending" })).toBe(true);
  });
  it("réécriture demandée : pas à relire (les actions exigent « pending »)", () => {
    expect(estARelire({ jobStatus: "needs_review", reviewStatus: "needs_edits" })).toBe(false);
  });
  it("CAS DU DÉFAUT : job encore needs_review mais relecture approuvée : plus à relire", () => {
    expect(estARelire({ jobStatus: "needs_review", reviewStatus: "approved" })).toBe(false);
  });
  it("relecture rejetée ou promue : plus à relire", () => {
    expect(estARelire({ jobStatus: "needs_review", reviewStatus: "rejected" })).toBe(false);
    expect(estARelire({ jobStatus: "needs_review", reviewStatus: "promoted_t1" })).toBe(false);
  });
  it("job d'un autre statut : jamais à relire", () => {
    expect(estARelire({ jobStatus: "publishing", reviewStatus: "pending" })).toBe(false);
    expect(estARelire({ jobStatus: "published", reviewStatus: null })).toBe(false);
  });
});

describe("filtreARelire (même règle, côté base)", () => {
  it("ne retient que les jobs needs_review dont la relecture est pending", () => {
    expect(filtreARelire()).toEqual({
      status: "needs_review",
      reviewQueue: { is: { status: "pending" } },
    });
  });
});
