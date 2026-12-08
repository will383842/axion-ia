// G1 : PROSPECTS_OBJECTIFS_ENABLED doit pouvoir être posé par coolify-drapeau.yml (cible worker seulement)
// et figurer au runbook R37 — un interrupteur qui n'est dans aucune liste ne s'allume que par accident.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const CLE = "PROSPECTS_OBJECTIFS_ENABLED";
const drapeau = readFileSync(".github/workflows/coolify-drapeau.yml", "utf8");
const runbook = readFileSync("docs/runbooks/R37-pilotage-seo-interrupteurs.md", "utf8");

describe(`${CLE}`, () => {
  it("est une option de coolify-drapeau.yml", () => {
    expect(drapeau).toContain(`- "${CLE}"`);
  });
  it("est refusé hors cible « worker »", () => {
    const garde = drapeau
      .split("\n")
      .find((l) => l.includes("SOURCES_SITE_INDEXNOW_ENABLED|") && l.includes('!= "worker"'));
    expect(garde).toBeDefined();
    expect(garde).toContain(`|${CLE}|`);
  });
  it("a sa ligne dans R37, avec le workflow comme moyen de pose", () => {
    const ligne = runbook.split("\n").find((l) => l.startsWith(`| \`${CLE}\``));
    expect(ligne).toBeDefined();
    expect(ligne).toContain("coolify-drapeau.yml");
    expect(ligne).not.toContain("Pas de workflow de pose");
  });
});
