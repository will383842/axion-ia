/**
 * Les liens épinglés dans la « Sélection » du profil LinkedIn (/appel, /guide-ia) et la landing du
 * Tour portent une carte du système d'images (`/api/og/images/<slug>`), calibrée 1200 × 675 avec
 * zone sûre 1200 × 630. Les anciens PNG de `public/og/pages/*` et le jpg du Tour ne sont plus cités
 * (les fichiers sont conservés).
 */

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const RACINE = process.cwd();

const PAGES = [
  { page: "src/app/[locale]/appel/page.tsx", carte: "diagnostic-ia" },
  { page: "src/app/[locale]/guide-ia/page.tsx", carte: "guide-ia" },
  { page: "src/app/tour-france-ia/page.tsx", carte: "tour-france-ia" },
] as const;

describe("images de partage des pages épinglées", () => {
  for (const { page, carte } of PAGES) {
    it(`${page} déclare la carte « ${carte} » et plus l'ancien PNG`, () => {
      const source = readFileSync(join(RACINE, page), "utf8");
      expect(source).toContain(`partageCarte("${carte}"`);
      expect(source).not.toContain("/og/pages/");
    });
  }

  it("les anciens fichiers sont conservés, aucun n'est supprimé", () => {
    expect(existsSync(join(RACINE, "public/og/pages/appel-45-min-gratuit.png"))).toBe(true);
    expect(existsSync(join(RACINE, "public/og/pages/guide-ia-2026-gratuit.png"))).toBe(true);
    expect(existsSync(join(RACINE, "private/ancien-partage-tour/opengraph-image.jpg"))).toBe(true);
  });
});
