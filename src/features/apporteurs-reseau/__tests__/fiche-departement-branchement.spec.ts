import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Verrou de branchement (LOCAL-2, 2.4 et 2.5) : la fiche du département est demandée juste après la page
 * générique, dans un try/catch propre et non bloquant ; le filet quotidien passe APRÈS les pages provisoires.
 */
const verification = readFileSync(join(__dirname, "..", "verification.ts"), "utf8");
const passage = readFileSync(join(__dirname, "..", "passage-quotidien.ts"), "utf8");

describe("fiche du département : branchement à la contresignature", () => {
  it("vient après la page provisoire, dans son propre try/catch, import paresseux", () => {
    const iPage = verification.indexOf("await creerPageProvisoire(apporteurId, maintenant)");
    const iFiche = verification.indexOf("await demanderFicheDeLApporteur(apporteurId)");
    expect(iPage).toBeGreaterThan(0);
    expect(iFiche).toBeGreaterThan(iPage);
    expect(verification.slice(iFiche - 220, iFiche)).toMatch(
      /try\s*\{\s*const \{ demanderFicheDeLApporteur \} =\s*await import\(/,
    );
    expect(verification.slice(iFiche, iFiche + 200)).toMatch(
      /catch \(err\)[\s\S]*signalerErreurReseau\("contresignature : fiche du département"/,
    );
    expect(iFiche).toBeLessThan(verification.indexOf("Contrat contresigné"));
    expect(verification).not.toMatch(/^import .*fiche-departement/m);
  });
});

describe("fiche du département : filet quotidien", () => {
  it("étape « fiches-departement » placée après « pages-provisoires »", () => {
    const a = passage.indexOf('"pages-provisoires",\n      async');
    const b = passage.indexOf('"fiches-departement",\n      async');
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(a);
  });
});
