/**
 * @vitest-environment node
 */
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";

const src = readFileSync("src/components/admin/collaborateurs/InformationDemandes.tsx", "utf8");

describe("InformationDemandes (source)", () => {
  it("composant serveur, formulaire natif, sans champ libre", () => {
    expect(src).not.toContain('"use client"');
    expect(src).not.toContain("useActionState");
    expect(src).not.toContain("<textarea");
    expect(src).not.toMatch(/type="text"/);
  });
  it("aucun mot interdit à l'écran", () => {
    expect(src).not.toMatch(/bloqu|suspendu/i);
    expect(src).toContain("Axion-IA.com");
  });
});
