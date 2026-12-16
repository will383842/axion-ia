// CONTENT_CHAINE_EDITORIALE et les six rôles de la chaîne doivent pouvoir être posés par
// coolify-drapeau.yml (liste fermée, valeurs true|false, bonne cible), sans qu'aucune autre règle
// ne change (docs/contenu/BRANCHEMENT-CHAINE-2026-12.md, § 4).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const drapeau = readFileSync(".github/workflows/coolify-drapeau.yml", "utf8");

const ROLES = ["STRATEG", "COLLECTEUR", "REDACTEUR", "EXPERT", "VERIFICATEUR", "EDITEUR"] as const;

describe("drapeaux de la chaîne éditoriale", () => {
  it.each(["CONTENT_CHAINE_EDITORIALE", ...ROLES.map((r) => `CONTENT_CHAINE_ROLE_${r}`)])(
    "%s est dans la liste fermée, une seule fois",
    (cle) => {
      expect(drapeau.match(new RegExp(`^\\s+- "${cle}"$`, "gm"))?.length).toBe(1);
    },
  );
  it("le chercheur (R1) n'est pas encore posable : aucun appelant", () => {
    expect(drapeau).not.toContain("CONTENT_CHAINE_ROLE_CHERCHEUR");
  });
  it("l'interrupteur général ne se pose que sur « les-deux » (worker et console du site)", () => {
    expect(drapeau).toContain(
      '[ "$CLE" = "CONTENT_CHAINE_EDITORIALE" ] && [ "$CIBLE" != "les-deux" ]',
    );
  });
  it("les six rôles ne se posent que sur « worker »", () => {
    expect(drapeau).toContain(
      '[[ "$CLE" =~ ^CONTENT_CHAINE_ROLE_(STRATEG|COLLECTEUR|REDACTEUR|EXPERT|VERIFICATEUR|EDITEUR)$ ]] && [ "$CIBLE" != "worker" ]',
    );
  });
  it("aucune valeur particulière : seul le motif true|false s'applique", () => {
    expect(drapeau).not.toMatch(/CONTENT_CHAINE_[A-Z_]*[^\n]*essai/);
    expect(drapeau).toContain(
      '[[ "$VALEUR" =~ ^(true|false)$ ]] || { echo "::error::true ou false"',
    );
  });
});
