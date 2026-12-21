import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { fichierEstPhotoFondateurHorsGoogle } from "@/content/galerie/photos-fondateur-hors-google";
import { PHOTOS_PRESSE_FONDATEUR } from "../presse-photos-fondateur";

describe("photos de presse du fondateur", () => {
  it("fichiers présents, texte alternatif rempli, et PAS cachés de Google", () => {
    expect(PHOTOS_PRESSE_FONDATEUR.length).toBeGreaterThan(0);
    for (const p of PHOTOS_PRESSE_FONDATEUR) {
      expect(existsSync(join(process.cwd(), "public", p.src))).toBe(true);
      expect(existsSync(join(process.cwd(), "public", p.telechargement))).toBe(true);
      expect(p.alt.length).toBeGreaterThan(20);
      expect(fichierEstPhotoFondateurHorsGoogle(p.src)).toBe(false);
      expect(fichierEstPhotoFondateurHorsGoogle(p.telechargement)).toBe(false);
    }
  });
});
