import { describe, expect, it } from "vitest";
import {
  WHERE_APPROUVE_A_PUBLIER,
  WHERE_ARTICLES_EN_LIGNE,
  WHERE_EN_RELECTURE,
} from "../filtres-suivi-publications";

describe("filtres du suivi des publications", () => {
  it("« En relecture » = fiches en attente, comme /review-queue", () => {
    expect(WHERE_EN_RELECTURE).toEqual({ status: "pending" });
  });
  it("« Approuvé » exclut les générations échouées ou déjà publiées", () => {
    const statuts = WHERE_APPROUVE_A_PUBLIER.job.status.in;
    expect(statuts).not.toContain("failed");
    expect(statuts).not.toContain("published");
    expect(statuts).toEqual(["approved", "publishing", "needs_review"]);
  });
  it("articles en ligne = filtre de /publications", () => {
    expect(WHERE_ARTICLES_EN_LIGNE).toEqual({ status: "published" });
  });
});
