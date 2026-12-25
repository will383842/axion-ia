import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Verrou de branchement (fiche G7) : la page provisoire est créée à la CONTRESIGNATURE (verification.ts), pas à la
 * signature (signature.ts, qui n'écrit que l'accord). L'appel doit rester non bloquant : dans un try/catch qui
 * signale l'erreur, avant la valeur de retour « Contrat contresigné ».
 */
const source = readFileSync(join(__dirname, "..", "verification.ts"), "utf8");

describe("page provisoire : branchement à la contresignature", () => {
  it("appelle creerPageProvisoire, dans un try/catch non bloquant", () => {
    const i = source.indexOf("await creerPageProvisoire(apporteurId, maintenant)");
    expect(i).toBeGreaterThan(0);
    const avant = source.slice(Math.max(0, i - 120), i);
    expect(avant).toMatch(/try\s*\{\s*(const \w+ = )?$/);
    const apres = source.slice(i, i + 200);
    expect(apres).toMatch(
      /catch \(err\)[\s\S]*signalerErreurReseau\("contresignature : page provisoire"/,
    );
  });

  it("appelle la création une seule fois, avant la valeur de retour « Contrat contresigné »", () => {
    expect(source.split("await creerPageProvisoire(").length).toBe(2);
    expect(source.indexOf("await creerPageProvisoire(")).toBeLessThan(
      source.indexOf("Contrat contresigné"),
    );
  });

  it("n'appelle pas la création depuis signature.ts (qui ne pose que l'accord)", () => {
    const signature = readFileSync(join(__dirname, "..", "signature.ts"), "utf8");
    expect(signature).not.toContain("creerPageProvisoire(");
  });
});
