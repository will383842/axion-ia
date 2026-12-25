import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const src = readFileSync("src/server/actions/content-gen/review.ts", "utf8");
const debut = src.indexOf("export async function approveReviewMalgreScore");
const corps = src.slice(debut, src.indexOf("Bulk approve reviews (P1-12"));

describe("action « Publier malgré le score » (garde-fous de structure)", () => {
  it("est unitaire : un identifiant, aucune boucle ni findMany", () => {
    expect(corps).toContain("id: string,");
    expect(corps).not.toMatch(/findMany|for \(|\.map\(|ids:/);
  });
  it("passe par la décision pure, le rôle super_admin et le journal d'audit", () => {
    expect(corps).toContain("evaluerForcageSousSeuil(");
    expect(corps).toContain('session.role !== "super_admin"');
    expect(corps).toContain('"content-gen.review.approve-malgre-score"');
  });
  it("n'écrit que la fiche et la sortie du job, via la file de publication existante", () => {
    expect(corps).toContain("enqueuePublish(id, true)");
    expect(corps).not.toMatch(/qualityScore:\s*\d|factCheckClaudePasse/);
  });
});
