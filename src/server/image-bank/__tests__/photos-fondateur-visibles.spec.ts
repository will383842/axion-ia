/**
 * Décision du propriétaire (21/12/2026, au soir) : TOUTES les photos du fondateur sont visibles sur
 * Google et Google Images, et téléchargeables. Ce test verrouille le retour du masquage décidé le
 * matin (#4328, annulé) : fiches `williams-jullin-*` et `axion-ia-williams-jullin-*` indexables,
 * annoncées dans les plans d'images, sans en-tête `noindex`.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { IMAGES_MASQUEES } from "@/content/galerie/images-masquees";
import { isGalleryPageIndexable } from "@/server/image-bank/indexabilite";

import config from "../../../../next.config";

const LONG = "x".repeat(120);
const SLUGS = [
  "williams-jullin-portrait-bureau",
  "axion-ia-williams-jullin-reunion-dirigeant",
  "axion-ia-williams-jullin-journee-ia-sante",
  "axion-ia-fondateur-williams-jullin-portrait-professionnel",
];
const lire = (rel: string) => readFileSync(path.join(process.cwd(), rel), "utf8");

describe("photos du fondateur : visibles sur Google", () => {
  it.each(SLUGS)("la fiche %s est indexable (fr)", (slug) => {
    const image = {
      module: null,
      targetCity: null,
      geoPlacename: null,
      filePath: `/image-bank/x/${slug}.webp`,
      translations: [{ slug }],
    };
    const tr = { slug, description: LONG, aiSummary: null, languageCode: "fr" };
    expect(isGalleryPageIndexable("fr", tr as never, image as never)).toBe(true);
  });

  it("aucune photo du fondateur dans la liste des images masquées", () => {
    for (const m of IMAGES_MASQUEES) expect(m.slug).not.toMatch(/williams-jullin/);
  });

  it("aucune règle de next.config ne pose un noindex sur leurs fichiers", async () => {
    const regles = (await config.headers?.()) as Array<{
      source: string;
      has?: unknown;
      headers: Array<{ key: string; value: string }>;
    }>;
    for (const r of regles) {
      const noindex = r.headers.some(
        (h) => h.key.toLowerCase() === "x-robots-tag" && /noindex/i.test(h.value),
      );
      if (noindex) expect(`${r.source} ${JSON.stringify(r.has ?? "")}`).not.toMatch(/jullin/);
    }
  });

  it("la route image-bank ne pose aucun X-Robots-Tag, les sources ne connaissent plus le masquage", () => {
    expect(lire("src/app/image-bank/[id]/[file]/route.ts")).not.toMatch(/X-Robots-Tag/i);
    for (const f of [
      "src/server/image-bank/indexabilite.ts",
      "src/server/image-bank/services/image-seo.service.ts",
      "src/lib/galerie/sans-masquees.ts",
      "src/server/site-explorer/route-enumerator.ts",
      "src/app/[locale]/galerie/[slug]/page.tsx",
      "src/app/[locale]/galerie/[slug]/telecharger/route.ts",
    ]) {
      expect(lire(f)).not.toMatch(/photos-fondateur-hors-google|HorsGoogle|PHOTOS_FONDATEUR_HORS/);
    }
  });

  it("robots.txt ne bloque ni /images/ ni /image-bank/", () => {
    const src = lire("src/app/robots.ts");
    expect(src).not.toMatch(/Disallow:\s*\/(images|image-bank)/i);
    expect(src).not.toMatch(/disallow[^\n]*["']\/(images|image-bank)/i);
  });
});

describe("photos de presse du fondateur : texte alternatif et légende propres à chaque photo", () => {
  it("alt et légende contiennent « Williams Jullin » et « Axion-IA.com », sans doublon", async () => {
    const { PHOTOS_PRESSE_FONDATEUR } = await import("@/content/presse-photos-fondateur");
    const textes = new Set<string>();
    for (const p of PHOTOS_PRESSE_FONDATEUR) {
      for (const t of [p.alt, p.legende]) {
        expect(t).toContain("Williams Jullin");
        expect(t).toContain("Axion-IA.com");
        expect(textes.has(t)).toBe(false);
        textes.add(t);
      }
    }
  });
});
