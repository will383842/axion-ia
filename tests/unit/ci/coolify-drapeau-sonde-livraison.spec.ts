// SONDE_LIVRAISON_ENABLED (lot L4e) : posable par `coolify-drapeau.yml`, et seulement sur « worker »
// (lue par le worker ; le site n'affiche que le dernier résultat enregistré).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const workflow = readFileSync(".github/workflows/coolify-drapeau.yml", "utf8");
const doc = readFileSync("docs/guides-reseau-interrupteurs.md", "utf8");

describe("SONDE_LIVRAISON_ENABLED dans coolify-drapeau.yml", () => {
  it("est dans la liste fermée des clés", () => {
    expect(workflow).toMatch(/^\s+- "SONDE_LIVRAISON_ENABLED"\r?$/m);
  });
  it("exige la cible worker", () => {
    expect(workflow).toMatch(
      /\[ "\$CLE" = "SONDE_LIVRAISON_ENABLED" \] && \[ "\$CIBLE" != "worker" \]/,
    );
  });
  it("est documenté, avec l'action à faire côté Zoho", () => {
    expect(doc).toContain("## Interrupteur `SONDE_LIVRAISON_ENABLED`");
    expect(doc).toContain("sonde-livraison@axion-ia.com");
  });
});
