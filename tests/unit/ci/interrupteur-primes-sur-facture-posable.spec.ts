// Les primes sur facture se posent par `coolify-drapeau.yml`, sur « les-deux » seulement, avec la
// confirmation écrite des réglages apporteur, et se lisent par `coolify-lire-drapeaux.yml`.
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const CLE = "APPORTEUR_PRIMES_SUR_FACTURE_ENABLED";
const lire = (f: string) => readFileSync(f, "utf8");
const workflow = lire(".github/workflows/coolify-drapeau.yml");

describe(CLE, () => {
  it("est dans la liste fermée et le `case` du workflow", () => {
    expect(workflow).toMatch(new RegExp(`^\\s+- "${CLE}"$`, "m"));
    expect(workflow).toContain(`|${CLE}|`);
  });

  it("n'est posable que sur « les-deux »", () => {
    expect(workflow).toContain(`if [ "$CLE" = "${CLE}" ] && [ "$CIBLE" != "les-deux" ]; then`);
  });

  it("est lisible, déclarée et documentée", () => {
    expect(lire(".github/workflows/coolify-lire-drapeaux.yml")).toContain(`"${CLE}"`);
    expect(lire("src/env.ts")).toContain(`${CLE}: z.string().optional()`);
    expect(lire("docs/runbooks/allumer-le-reseau-d-apporteurs.md")).toContain(CLE);
  });
});
