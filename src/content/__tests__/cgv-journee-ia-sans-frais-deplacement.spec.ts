/**
 * Journée IA : le prix comprend le déplacement, aucun frais de déplacement en supplément.
 *
 * Ce test est en attente (`it.skip`) : le texte des CGV ne peut pas changer sans une
 * nouvelle version (`cgv-version.ts`, archive, empreintes). À activer avec la nouvelle version.
 */
import { describe, it, expect } from "vitest";
import { getLegal } from "@/content/legal";

describe("CGV : article 47 (Journée en entreprise) sans frais de déplacement", () => {
  it.skip("l'article 47 ne parle plus de frais de déplacement", () => {
    const art47 = getLegal("conditions-generales").fr.sections.find((s) =>
      /^Article 47\. /.test(s.title),
    );
    expect(art47?.body ?? "").not.toMatch(/frais de d[ée]placement/i);
  });
});
