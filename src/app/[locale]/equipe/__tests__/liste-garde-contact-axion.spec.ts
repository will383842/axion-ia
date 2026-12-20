// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Page générique (liste de l'équipe) : le lien vers Axion-IA.com reste, aucune page d'apporteur n'y est concernée. */
describe("liste /equipe : le lien vers Axion-IA.com reste", () => {
  const source = readFileSync(join(__dirname, "..", "page.tsx"), "utf8");

  it("garde le lien de réservation d'un appel avec Axion-IA.com", () => {
    expect(source).toContain('libelleAppel="Réserver un appel avec Axion-IA.com"');
    expect(source).toContain('appelHref="/appel"');
  });
});
