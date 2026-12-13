import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BRAND } from "@/lib/brand";

const lire = (chemin: string) => readFileSync(join(process.cwd(), chemin), "utf8");

describe("libellé « Axion-IA.com » du haut de page (GAB-2)", () => {
  for (const f of [
    "src/lib/equipe/reponse-courte.ts",
    "src/components/equipe/HeroCollaborateur.tsx",
  ]) {
    it(`${f} : jamais « Axion-IA à » ni « Axion-IA.com {dans »`, () => {
      const t = lire(f);
      expect(t).not.toMatch(/Axion-IA à/);
      expect(t).not.toMatch(/Axion-IA\.com\s*\{dans/);
    });
  }
  it("le nom d'organisation du JSON-LD reste « Axion-IA »", () => {
    expect(BRAND.name).toBe("Axion-IA");
  });
});
