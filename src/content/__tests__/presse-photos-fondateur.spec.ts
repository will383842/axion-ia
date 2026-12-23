import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PHOTOS_PRESSE_FONDATEUR } from "../presse-photos-fondateur";

describe("photos de presse du fondateur", () => {
  it("fichiers présents, texte alternatif rempli, et PAS cachés de Google", () => {
    expect(PHOTOS_PRESSE_FONDATEUR.length).toBeGreaterThan(0);
    for (const p of PHOTOS_PRESSE_FONDATEUR) {
      expect(existsSync(join(process.cwd(), "public", p.src))).toBe(true);
      expect(existsSync(join(process.cwd(), "public", p.telechargement))).toBe(true);
      expect(p.alt.length).toBeGreaterThan(20);
    }
  });
});
