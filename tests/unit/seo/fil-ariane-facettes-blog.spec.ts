// @vitest-environment node
/**
 * N5 — facettes du blog (auteur, secteur, service, tag, taille).
 *
 * Ces routes répondent 301 vers /blog (next.config.ts), mais leur code existe encore.
 * Chaque page n'a qu'un seul émetteur de BreadcrumbList : `<Breadcrumbs>` (avec « Accueil »),
 * jamais un second JSON-LD sans « Accueil » au même `@id`.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const FACETTES = ["auteur", "secteur", "service", "tag", "taille"] as const;

describe("facettes du blog : un seul fil, avec « Accueil »", () => {
  for (const f of FACETTES) {
    const src = readFileSync(
      join(process.cwd(), `src/app/[locale]/blog/${f}/[slug]/page.tsx`),
      "utf8",
    );
    it(`${f} : pas de second JSON-LD de fil`, () => {
      expect(src).not.toMatch(/buildBreadcrumbJsonLd/);
      expect(src).not.toMatch(/jsonld-breadcrumb-blog-/);
    });
    it(`${f} : <Breadcrumbs> reste le seul émetteur`, () => {
      const composants = (src.match(/<Breadcrumbs\b[^>]*>/g) ?? []).filter(
        (m) => !/emitJsonLd=\{false\}/.test(m),
      );
      expect(composants).toHaveLength(1);
    });
  }
});
