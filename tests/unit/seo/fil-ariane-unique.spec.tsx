// @vitest-environment node
/**
 * N3 — un seul BreadcrumbList par modèle de page (/secteurs/**, /guides).
 *
 * Un fil d'Ariane peut être émis de trois façons : le composant `<Breadcrumbs>` (qui
 * émet son JSON-LD par défaut), la fabrique `buildBreadcrumbJsonLd`, ou un nœud écrit
 * à la main. Chaque page doit en cumuler EXACTEMENT un.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { kbFilItems } from "../../../src/app/[locale]/connaissances/_views/fil-kb";
import { describe, expect, it } from "vitest";

function lire(chemin: string): string {
  return readFileSync(join(process.cwd(), chemin), "utf8");
}

/** Nombre d'émetteurs de BreadcrumbList dans le source d'une page. */
export function compterEmetteurs(src: string): number {
  const composants = (src.match(/<Breadcrumbs\b[^>]*>/g) ?? []).filter(
    (m) => !/emitJsonLd=\{false\}/.test(m),
  ).length;
  const fabriques = (src.match(/buildBreadcrumbJsonLd\(/g) ?? []).length;
  const enDur = (src.match(/["']@type["']\s*:\s*["']BreadcrumbList["']/g) ?? []).length;
  return composants + fabriques + enDur;
}

const MODELES = [
  "src/app/[locale]/secteurs/page.tsx",
  "src/app/[locale]/secteurs/[secteur]/page.tsx",
  "src/app/[locale]/secteurs/[secteur]/[activite]/page.tsx",
  "src/app/[locale]/guides/page.tsx",
  // N4
  "src/app/[locale]/connaissances/[slug]/page.tsx",
  "src/app/[locale]/connaissances/_views/KbListingView.tsx",
] as const;

describe("un seul BreadcrumbList par modèle", () => {
  for (const modele of MODELES) {
    it(`${modele} : exactement un émetteur`, () => {
      expect(compterEmetteurs(lire(modele))).toBe(1);
    });
  }

  it("/guides : le fil visible n'émet rien, le fil du @graph vient de buildBreadcrumbJsonLd", () => {
    const src = lire("src/app/[locale]/guides/page.tsx");
    expect(src).toMatch(/<Breadcrumbs[^>]*emitJsonLd=\{false\}/);
    expect(src).toMatch(/buildBreadcrumbJsonLd\(/);
  });

  it("pages secteurs : plus de second JSON-LD de fil (le composant émet le fil)", () => {
    for (const modele of MODELES.slice(0, 3)) {
      expect(lire(modele)).not.toMatch(/breadcrumbJsonLd/);
    }
  });
});

describe("N4 — /connaissances", () => {
  it("la fiche n'a plus de second JSON-LD de fil (sans « Accueil »)", () => {
    expect(lire("src/app/[locale]/connaissances/[slug]/page.tsx")).not.toMatch(
      /jsonld-breadcrumb-connaissance/,
    );
  });

  it("page 1 : Accueil > Connaissances (le hub)", () => {
    expect(kbFilItems(1)).toEqual([{ href: "/connaissances", label: "Connaissances" }]);
  });

  it("page 3 : le dernier élément est la page elle-même, à son adresse canonique", () => {
    const items = kbFilItems(3);
    expect(items).toHaveLength(2);
    expect(items[0]).toEqual({ href: "/connaissances", label: "Connaissances" });
    expect(items[1]).toEqual({ href: "/connaissances/page/3", label: "Page 3" });
  });
});
