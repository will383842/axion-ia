// @vitest-environment node
import { statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { PHOTOS_FONDATEUR, photoFondateurPour } from "../photos-fondateur";
import { RACINES_IMAGES_ADMISES } from "../regles";

describe("photos du fondateur", () => {
  it("compte entre 5 et 8 photos, de la banque, présentes dans public/", () => {
    expect(PHOTOS_FONDATEUR.length).toBeGreaterThanOrEqual(5);
    expect(PHOTOS_FONDATEUR.length).toBeLessThanOrEqual(8);
    for (const p of PHOTOS_FONDATEUR) {
      expect(
        RACINES_IMAGES_ADMISES.some((r) => p.src.startsWith(r)),
        p.src,
      ).toBe(true);
      expect(p.src).toMatch(/williams-jullin/);
      expect(statSync(join(process.cwd(), "public", p.src)).isFile()).toBe(true);
    }
  });

  it("alt distincts, soignés, sans mot interdit ni photo de collaborateur", () => {
    const alts = PHOTOS_FONDATEUR.map((p) => p.alt);
    expect(new Set(alts).size).toBe(alts.length);
    expect(new Set(PHOTOS_FONDATEUR.map((p) => p.src)).size).toBe(alts.length);
    for (const a of alts) {
      expect(a.length).toBeGreaterThanOrEqual(5);
      expect(a.length).toBeLessThanOrEqual(140);
      expect(a).not.toMatch(/apporteu|indépendant|réseau|commercial|collaborat/i);
    }
  });

  it("rotation stable par chemin, insensible à la casse, au slash final et à la requête", () => {
    expect(photoFondateurPour("/fr/a-propos")).toEqual(photoFondateurPour("/fr/a-propos"));
    expect(photoFondateurPour("/fr/a-propos/?x=1#y")).toEqual(photoFondateurPour("/FR/a-propos"));
  });

  it("les pages se répartissent sur plusieurs photos", () => {
    const chemins = Array.from({ length: 60 }, (_, i) => `/fr/page-${i}`);
    const vues = new Set(chemins.map((c) => photoFondateurPour(c).src));
    expect(vues.size).toBeGreaterThanOrEqual(5);
  });
});
