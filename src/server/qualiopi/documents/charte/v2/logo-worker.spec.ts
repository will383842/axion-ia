// @vitest-environment node

/**
 * Le worker émet des factures (plan récurrent) : chaque logo lu par la charte v2 doit être copié
 * dans son image, sinon la pièce sort sans logo, sans la moindre erreur.
 */

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FICHIERS_LOGO } from "./logo";

const dockerfile = readFileSync(join(process.cwd(), "Dockerfile.worker"), "utf8");

describe("logos des PDF charte v2 dans l'image du worker", () => {
  for (const fichier of Object.values(FICHIERS_LOGO)) {
    it(`${fichier} existe et est copié`, () => {
      expect(existsSync(join(process.cwd(), "public", fichier))).toBe(true);
      expect(dockerfile).toMatch(
        new RegExp(`^COPY .*/app/public/${fichier.replace(/\./g, "\\.")} \\./public/$`, "m"),
      );
    });
  }
});
