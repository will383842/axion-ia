/**
 * F150 — le prompt des pages villes ne promet aucun délai.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: { bannedPhrase: { findMany: vi.fn(async () => []) } },
}));

import { readFileSync } from "node:fs";
import { join } from "node:path";

describe("ville-hub-copy — aucun délai promis (F150)", () => {
  const source = readFileSync(join(__dirname, "..", "ville-hub-copy.ts"), "utf8");

  it("ne contient plus « jours ouvrés »", () => {
    expect(source).not.toMatch(/jours? ouvr/i);
  });

  it("interdit tout délai annoncé dans la FAQ géolocalisée", () => {
    expect(source).toContain("jamais de délai annoncé");
    expect(source).not.toContain("(délais, méthode");
  });
});
