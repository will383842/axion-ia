// Les interrupteurs de l'annonce et des primes de challenge doivent pouvoir être posés par le workflow
// `coolify-drapeau.yml`, et uniquement sur « les-deux » (le site décide ou affiche, le worker agit).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const workflow = readFileSync(".github/workflows/coolify-drapeau.yml", "utf8");
const runbook = readFileSync("docs/runbooks/allumer-le-reseau-d-apporteurs.md", "utf8");
const CLES = ["APPORTEUR_CHALLENGES_ANNONCE_ENABLED", "APPORTEUR_CHALLENGES_PRIMES_ENABLED"];

describe.each(CLES)("%s", (cle) => {
  it("est dans la liste fermée du workflow", () => {
    expect(workflow).toMatch(new RegExp(`^\\s+- "${cle}"$`, "m"));
  });
  it("n'est posable que sur « les-deux »", () => {
    expect(workflow).toMatch(
      /APPORTEUR_CHALLENGES_\(ANNONCE\|PRIMES\)_ENABLED\$ \]\] && \[ "\$CIBLE" != "les-deux"/,
    );
  });
  it("est documentée dans le runbook", () => {
    expect(runbook).toContain(cle);
  });
});
