// @vitest-environment node
/**
 * Fiche formation (parcours base de données) : le fil d'Ariane est visible ET déclaré à
 * Google, une seule fois, depuis la même liste (composant `<Breadcrumbs>`).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = readFileSync(
  join(process.cwd(), "src/app/[locale]/formations/[slug]/page.tsx"),
  "utf8",
);

describe("fiche formation : un seul fil d'Ariane, déclaré", () => {
  it("passe par <Breadcrumbs> (qui émet le BreadcrumbList), exactement une fois", () => {
    const composants = (SRC.match(/<Breadcrumbs\b[^>]*>/g) ?? []).filter(
      (m) => !/emitJsonLd=\{false\}/.test(m),
    );
    expect(composants).toHaveLength(1);
  });

  it("n'écrit plus de fil à la main ni de BreadcrumbList en dur", () => {
    expect(SRC).not.toMatch(/aria-label="Fil d'Ariane"/);
    expect(SRC).not.toMatch(/["']@type["']\s*:\s*["']BreadcrumbList["']/);
    expect(SRC).not.toMatch(/n'existe pas → niveau retiré/);
  });

  it("la liste est Formations › titre de la fiche (Accueil est ajouté par le composant)", () => {
    expect(SRC).toMatch(/href: "\/formations"/);
    expect(SRC).toMatch(/label: f\.titre/);
  });

  it("titre : un seul séparateur « · », marque laissée au gabarit", () => {
    expect(SRC).toMatch(/const title = `\$\{f\.titre\} · Formation IA`/);
    expect(SRC).not.toMatch(/— Formation IA · Axion-IA/);
  });
});
