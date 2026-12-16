import { describe, expect, it } from "vitest";

import { FORBIDDEN_PRODUCTION_MENTION } from "../../utils/production-mention";

describe("FORBIDDEN_PRODUCTION_MENTION", () => {
  it.each([
    "Image générée par l’IA",
    "Image générée par IA",
    "AI-generated visual",
    "Created with DALL-E",
    "Midjourney",
  ])("refuse « %s »", (texte) => {
    expect(FORBIDDEN_PRODUCTION_MENTION.test(texte)).toBe(true);
  });

  it.each([
    "Dalle béton coulée sur chantier",
    "Dallas",
    "rapport généré automatiquement",
    "Tableau de bord IA pour PME",
  ])("accepte « %s »", (texte) => {
    expect(FORBIDDEN_PRODUCTION_MENTION.test(texte)).toBe(false);
  });
});
