/**
 * @vitest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { slugDeLaPageDeOrigine } from "../origine-page";

const e = (utmTerm: string | null, utmContent: string | null = null) => ({ utmTerm, utmContent });

describe("slugDeLaPageDeOrigine [E8b]", () => {
  it("equipe-<x> exact → <x>", () => {
    expect(slugDeLaPageDeOrigine(e("equipe-marie-lyon"))).toBe("marie-lyon");
  });

  it.each([
    "equipe-hub",
    "equipe-page",
    "equipe-page-email",
    "equipe-marie-lyon-email",
    "equipe-",
    "equipe-Marie-Lyon",
    "equipe-marie lyon",
    "autre-marie-lyon",
    "",
  ])("valeur générique ou invalide « %s » → null", (v) => {
    expect(slugDeLaPageDeOrigine(e(v))).toBeNull();
  });

  it("sans utmTerm, lit utmContent de forme diagnostic:equipe-<x>", () => {
    expect(slugDeLaPageDeOrigine(e(null, "diagnostic:equipe-marie-lyon"))).toBe("marie-lyon");
    expect(slugDeLaPageDeOrigine(e(null, "diagnostic:equipe-hub"))).toBeNull();
    expect(slugDeLaPageDeOrigine(e(null, "diagnostic:autre"))).toBeNull();
  });

  it("utmTerm l'emporte sur utmContent", () => {
    expect(slugDeLaPageDeOrigine(e("equipe-paul-nice", "diagnostic:equipe-marie-lyon"))).toBe(
      "paul-nice",
    );
  });

  it("aucune valeur → null", () => {
    expect(slugDeLaPageDeOrigine(e(null, null))).toBeNull();
  });

  it("le module n'envoie aucun e-mail et n'écrit aucun événement (garde par lecture du source)", () => {
    const src = readFileSync(join(__dirname, "..", "origine-page.ts"), "utf8").replace(
      /\/\*[\s\S]*?\*\/|\/\/.*$/gm,
      "",
    );
    expect(src).not.toMatch(/enqueueEmail|teamMemberEvent|TeamMemberEvent|prisma/);
  });
});
