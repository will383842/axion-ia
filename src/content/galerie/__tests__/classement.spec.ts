import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { cibleSlugGalerie } from "@/lib/galerie/redirections-g9-3";
import { imageEstMasquee } from "@/content/galerie/images-masquees";
import {
  MODULE_DES_VITRINES_HORS_GRAINE,
  SLUGS_HORS_GRAINE,
  THEME_DES_IMAGES,
  THEMES,
  THEMES_A_COMPLETER,
  VITRINES,
} from "@/content/galerie/classement";

const RACINE = process.cwd();
const SEED = readFileSync(join(RACINE, "prisma/seeds/image-bank/seed-images.ts"), "utf8");
const FICHES: Array<{ slug: string; module: string }> = JSON.parse(
  readFileSync(join(RACINE, "docs/image-bank/williams/fiches.json"), "utf8"),
);

const lireLot = (dossier: string): Array<{ slug: string; module: string }> =>
  JSON.parse(readFileSync(join(RACINE, "docs/image-bank", dossier, "fiches.json"), "utf8"));
const FICHES_LOTS_2026_12 = [lireLot("banque-2026-12"), lireLot("banque-services-2026-12")].flat();

const ENTREES = [...SEED.matchAll(/slug: "([^"]+)",\s*module: "([^"]+)"/g)].map(
  (m) => [m[1] as string, m[2] as string] as const,
);
const MODULE_GRAINE = new Map<string, string>([
  ...ENTREES,
  ...FICHES.map((f) => [f.slug, f.module] as const),
  ...FICHES_LOTS_2026_12.map((f) => [f.slug, f.module] as const),
]);
const EN_RETRAIT = "axion-ia-williams-jullin-portrait-salle-de-reunion";

/** Slugs `implementations` PUBLIÉS : les anciens slugs en 301 sont remplacés par leur cible. */
const IMPLEMENTATIONS_PUBLIEES = new Set(
  [...MODULE_GRAINE]
    .filter(([, m]) => m === "implementations")
    .map(([s]) => cibleSlugGalerie(s) ?? s),
);

describe("classement de la banque d'images", () => {
  it("chaque image « mise en place » publiée a exactement un thème, et il y en a 91 (82 + 9 des lots 2026-12)", () => {
    expect(IMPLEMENTATIONS_PUBLIEES.size).toBe(91);
    expect(Object.keys(THEME_DES_IMAGES).sort()).toEqual([...IMPLEMENTATIONS_PUBLIEES].sort());
  });

  it("les thèmes d'images sont des tâches de la mise en place déclarées", () => {
    const taches = new Set(
      THEMES.filter((t) => t.module === "implementations").map((t) => t.theme),
    );
    for (const [slug, cle] of Object.entries(THEME_DES_IMAGES)) {
      expect(taches.has(cle), `${slug} → ${cle}`).toBe(true);
    }
    expect(taches.size).toBe(8);
  });

  it("aucun slug classé n'est inconnu de la graine, sauf la liste « hors graine »", () => {
    const horsGraine = new Set(SLUGS_HORS_GRAINE);
    for (const slug of Object.keys(THEME_DES_IMAGES)) {
      expect(MODULE_GRAINE.has(slug) || horsGraine.has(slug), slug).toBe(true);
    }
    for (const slug of SLUGS_HORS_GRAINE) expect(MODULE_GRAINE.has(slug), slug).toBe(false);
  });

  it("aucun ancien slug redirigé en 301 n'est classé", () => {
    for (const slug of Object.keys(THEME_DES_IMAGES))
      expect(cibleSlugGalerie(slug), slug).toBeNull();
  });

  it("l'image en cours de retrait n'est classée ni mise en vitrine", () => {
    expect(THEME_DES_IMAGES[EN_RETRAIT]).toBeUndefined();
    expect(Object.values(VITRINES).flat()).not.toContain(EN_RETRAIT);
  });

  it("les clés de thème respectent ^[a-z0-9-]+$ et sont uniques", () => {
    const cles = THEMES.map((t) => t.cle);
    expect(new Set(cles).size).toBe(cles.length);
    for (const cle of cles) expect(cle).toMatch(/^[a-z0-9-]+$/);
    for (const t of THEMES) if (t.theme) expect(t.theme).toMatch(/^[a-z0-9-]+$/);
  });

  it("chaque thème a une entrée de vitrines", () => {
    expect(Object.keys(VITRINES).sort()).toEqual(THEMES.map((t) => t.cle).sort());
  });

  it("de 4 à 6 vitrines par thème, sauf les thèmes à compléter (écrits) et les villes", () => {
    for (const t of THEMES) {
      const n = VITRINES[t.cle]?.length ?? 0;
      expect(n, t.cle).toBeLessThanOrEqual(6);
      if (t.cle === "villes") expect(n).toBe(0);
      else if (THEMES_A_COMPLETER.includes(t.cle)) expect(n, t.cle).toBeLessThan(4);
      else expect(n, t.cle).toBeGreaterThanOrEqual(4);
    }
    for (const cle of THEMES_A_COMPLETER) expect(THEMES.some((t) => t.cle === cle)).toBe(true);
  });

  it("les vitrines ne sont ni masquées, ni Grenoble, ni chiffrées dans leur slug", () => {
    for (const slug of Object.values(VITRINES).flat()) {
      expect(imageEstMasquee(slug), `${slug} est masquée`).toBe(false);
      expect(slug).not.toMatch(/grenobl/i);
      expect(slug).not.toMatch(/euros|pourcent/);
      expect(slug).not.toMatch(/\d{2,}/);
    }
  });

  it("une vitrine n'apparaît qu'une fois, est connue, et est de la bonne rubrique", () => {
    const vus = new Set<string>();
    const horsGraine = new Set(SLUGS_HORS_GRAINE);
    for (const t of THEMES) {
      for (const slug of VITRINES[t.cle] ?? []) {
        expect(vus.has(slug), `${slug} en double`).toBe(false);
        vus.add(slug);
        if (t.module === "implementations") {
          expect(THEME_DES_IMAGES[slug], slug).toBe(t.theme);
          continue;
        }
        const rubrique = MODULE_GRAINE.get(slug) ?? MODULE_DES_VITRINES_HORS_GRAINE[slug];
        expect(rubrique, `${slug} : module inconnu`).toBe(t.module);
        expect(horsGraine.has(slug)).toBe(false);
      }
    }
  });

  it("les vitrines hors graine ont leur fichier image dans public/images", async () => {
    const { existsSync } = await import("node:fs");
    for (const slug of Object.values(VITRINES).flat()) {
      const entree = MODULE_GRAINE.has(slug) ? cibleSlugGalerie(slug) : null;
      expect(entree).toBeNull();
      const fichier = join(RACINE, "public/images", `${slug}.webp`);
      const impl = THEME_DES_IMAGES[slug];
      // Une fiche renommée par G9-3 garde l'ancien nom de fichier : on ne l'exige pas.
      if (!impl || !SLUGS_HORS_GRAINE.includes(slug)) expect(existsSync(fichier), slug).toBe(true);
    }
  });
});
