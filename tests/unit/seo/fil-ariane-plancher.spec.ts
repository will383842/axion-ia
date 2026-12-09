// @vitest-environment node
/**
 * N11 : garde permanente côté source. Le plan H7 L4 (« données structurées ramenées à l'utile »)
 * ne doit JAMAIS retirer un BreadcrumbList : le rapport « Fils d'Ariane » de Google suit ces fils.
 *
 * Cliquet mesuré le 09/12/2026 : 117 `page.tsx` appellent `<Breadcrumbs>` ou `buildBreadcrumbJsonLd`.
 * Le plancher laisse une marge pour le retrait voulu de pages mortes (N5) ; il ne monte qu'avec
 * une décision écrite, jamais en silence.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = join(__dirname, "..", "..", "..");
const PLANCHER_PAGES_AVEC_FIL = 110;

function pages(dossier: string, sortie: string[] = []): string[] {
  for (const nom of readdirSync(dossier)) {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) {
      if (nom !== "node_modules" && nom !== "__tests__") pages(chemin, sortie);
    } else if (nom === "page.tsx") sortie.push(chemin);
  }
  return sortie;
}

describe("fil d'Ariane : plancher permanent (N11, garde de H7 L4)", () => {
  it("le composant et le générateur émettent toujours un BreadcrumbList", () => {
    const composant = readFileSync(join(RACINE, "src/components/nav/Breadcrumbs.tsx"), "utf8");
    const seo = readFileSync(join(RACINE, "src/lib/seo.ts"), "utf8");
    expect(composant).toContain("buildBreadcrumbJsonLd");
    expect(composant).not.toMatch(/"use client"/);
    expect(seo).toMatch(/"@type":\s*"BreadcrumbList"/);
    expect(seo).toContain("export function buildBreadcrumbJsonLd");
  });

  it("le nombre de pages qui portent un fil ne descend pas sous le plancher", () => {
    const avecFil = pages(join(RACINE, "src/app")).filter((f) =>
      /<Breadcrumbs|buildBreadcrumbJsonLd/.test(readFileSync(f, "utf8")),
    );
    expect(avecFil.length).toBeGreaterThanOrEqual(PLANCHER_PAGES_AVEC_FIL);
  });
});
