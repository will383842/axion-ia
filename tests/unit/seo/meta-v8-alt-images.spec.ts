import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { FORMATIONS_V2 } from "@/content/formations/catalog-v2";
import { FORMATION_CARD_PHOTOS } from "@/content/formations/catalog-v2-photos";
import { getFormationImage } from "@/content/formations/catalog-v2-facts";

// V8 (images des pages) : alt des cartes de formation = description française
// de l'image, ≤ 125 caractères, sans mot interdit, sans crédit anglais.
const INTERDITS = [
  /photo/i,
  /générée par/i,
  /cabinet/i,
  /\bgrenoble\b/i,
  /€|%/,
  /garanti/i,
  /\bclients?\b|témoignage|\bavis\b/i,
  /Axion[ -]IA/,
];

describe("V8 · alt des cartes de formation", () => {
  const entrees = Object.entries(FORMATION_CARD_PHOTOS);

  it("couvre les 22 cartes", () => {
    expect(entrees).toHaveLength(22);
  });

  it.each(entrees)("%s : alt français descriptif, borné", (slug, photo) => {
    expect(photo.altFr.length).toBeGreaterThan(20);
    expect(photo.altFr.length).toBeLessThanOrEqual(125);
    expect(photo.altFr).not.toMatch(/\\|\(|\)/);
    for (const m of INTERDITS) expect(photo.altFr).not.toMatch(m);
    // l'alt anglais du photographe ne fuit plus dans l'alt servi
    expect(photo.altFr).not.toBe(photo.alt);
    expect(photo.alt.endsWith("\\")).toBe(false);
    void slug;
  });

  it("la fiche sert l'alt français seul (sans titre, sans anglais)", () => {
    for (const f of FORMATIONS_V2) {
      const photo = FORMATION_CARD_PHOTOS[f.slugFr];
      if (!photo || f.imageSrc) continue;
      expect(getFormationImage(f).altFr).toBe(f.imageAltFr ?? photo.altFr);
    }
  });
});

describe("V8 · alt des aperçus /appel et /guide-ia", () => {
  const lire = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
  it("/appel et /guide-ia déclarent l'alt retenu", () => {
    expect(lire("src/app/[locale]/appel/page.tsx")).toContain(
      "Williams Jullin, fondateur d'Axion-IA, et l'invitation : Parlons de votre projet IA, 45 minutes, gratuit",
    );
    expect(lire("src/app/[locale]/guide-ia/page.tsx")).toContain(
      "Guide IA 2026 gratuit : couverture du guide PDF de 40 pages pour les dirigeants",
    );
  });
});
