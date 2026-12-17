import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** P-gsc-8 : le champ `contents[].indexed` de Google est déprécié ; plus aucun usage dans le code. */
const RACINE = process.cwd();
const FICHIERS = [
  "src/server/content-gen/seo/gsc-client.ts",
  "src/server/seo-pilotage/ecran/tendances-indexation.ts",
  "src/app/[locale]/(admin)/[adminPrefix]/content-gen/pilotage/_v2/Indexation.tsx",
];

describe("champ sitemaps `indexed` déprécié", () => {
  for (const f of FICHIERS) {
    it(`${f} ne lit plus indexed / indexees`, () => {
      const t = readFileSync(join(RACINE, f), "utf8");
      expect(t).not.toMatch(/\bc\.indexed\b|indexed\?: unknown|\bindexees\b/);
    });
  }
  it("la colonne « Lu par Google le » remplace l'ancienne", () => {
    const t = readFileSync(join(RACINE, FICHIERS[2]!), "utf8");
    expect(t).toContain("Lu par Google le");
    expect(t).toContain("derniereLecture");
  });
});
