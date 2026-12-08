// PROSPECTS_ARRIVEE_ENABLED : posable par `coolify-drapeau.yml`, et seulement sur « les-deux »
// (l'app enregistre l'arrivée, le worker porte la purge à 13 mois).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const workflow = readFileSync(".github/workflows/coolify-drapeau.yml", "utf8");

describe("PROSPECTS_ARRIVEE_ENABLED dans coolify-drapeau.yml", () => {
  it("est dans la liste fermée des clés", () => {
    expect(workflow).toMatch(/^\s+- "PROSPECTS_ARRIVEE_ENABLED"$/m);
  });
  it("exige la cible les-deux", () => {
    expect(workflow).toMatch(
      /\[ "\$CLE" = "PROSPECTS_ARRIVEE_ENABLED" \] && \[ "\$CIBLE" != "les-deux" \]/,
    );
  });
});
