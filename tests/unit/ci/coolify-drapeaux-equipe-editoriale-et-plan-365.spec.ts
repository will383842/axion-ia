// CONTENT_EQUIPE_EDITORIALE et CONTENT_PLAN_365 doivent pouvoir être posés par coolify-drapeau.yml
// (liste fermée, valeurs true|false, bonne cible), sans qu'aucune autre règle ne change.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const drapeau = readFileSync(".github/workflows/coolify-drapeau.yml", "utf8");

describe("drapeaux de l'équipe éditoriale et du plan 365", () => {
  it.each([
    "CONTENT_EQUIPE_EDITORIALE",
    "CONTENT_PLAN_365",
    "CONTENT_PLAN_365_PUBLICATION_AUTO",
    "CONTENT_GEN_FACTCHECK_CLAUDE",
  ])("%s est dans la liste fermée, une seule fois", (cle) => {
    expect(drapeau.match(new RegExp(`^\\s+- "${cle}"$`, "gm"))?.length).toBe(1);
  });
  it("l'équipe éditoriale ne se pose que sur « les-deux » (worker et site la lisent)", () => {
    expect(drapeau).toContain(
      '[ "$CLE" = "CONTENT_EQUIPE_EDITORIALE" ] && [ "$CIBLE" != "les-deux" ]',
    );
  });
  it("le plan 365 ne se pose que sur « worker » (seul l'orchestrateur le lit)", () => {
    expect(drapeau).toContain('[ "$CLE" = "CONTENT_PLAN_365" ] && [ "$CIBLE" != "worker" ]');
  });
  it("la publication automatique du plan 365 ne se pose que sur « worker »", () => {
    expect(drapeau).toContain(
      '[ "$CLE" = "CONTENT_PLAN_365_PUBLICATION_AUTO" ] && [ "$CIBLE" != "worker" ]',
    );
  });
  it("le fact-check Claude ne se pose que sur « les-deux » (worker et approbation en lot du site)", () => {
    expect(drapeau).toContain(
      '[ "$CLE" = "CONTENT_GEN_FACTCHECK_CLAUDE" ] && [ "$CIBLE" != "les-deux" ]',
    );
  });
  it("aucune valeur particulière : seul le motif true|false s'applique", () => {
    expect(drapeau).not.toMatch(/CONTENT_EQUIPE_EDITORIALE[^\n]*essai/);
    expect(drapeau).toContain(
      '[[ "$VALEUR" =~ ^(true|false)$ ]] || { echo "::error::true ou false"',
    );
  });
});
