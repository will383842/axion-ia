// @vitest-environment node
/**
 * N10 — fils écrits à la main → helper commun (`/appel`, `/tour-france-ia`, fondateur).
 *
 * Plus aucun BreadcrumbList écrit en dur hors de `seo.ts` et des fichiers de graph
 * listés ci-dessous (liste blanche) ; premier libellé « Accueil » partout ; fil visible
 * sur `/tour-france-ia`, avec l'adresse de sa canonique (sans `/fr`).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

import { jsonLdDuTour } from "@/app/tour-france-ia/jsonld";
import { META } from "@/app/tour-france-ia/contenu";
import { buildBreadcrumbNode } from "@/lib/seo/breadcrumb-node";
import { SITE_URL } from "@/lib/site-url";

const RACINE = process.cwd();

/** Fichiers autorisés à écrire `"@type": "BreadcrumbList"` en dur (fabrique + graphes). */
const LISTE_BLANCHE = new Set([
  "src/lib/seo.ts",
  "src/lib/seo/breadcrumb-node.ts",
  "src/lib/seo/video-jsonld.ts",
  "src/server/image-bank/services/image-jsonld-graph.service.ts",
  "src/server/image-bank/services/image-seo.service.ts",
]);

function fichiers(dir: string, sortie: string[] = []): string[] {
  for (const nom of readdirSync(dir)) {
    const p = join(dir, nom);
    if (statSync(p).isDirectory()) {
      if (nom === "__tests__" || nom === "node_modules") continue;
      fichiers(p, sortie);
    } else if (/\.(ts|tsx)$/.test(nom) && !/\.(spec|test)\./.test(nom)) sortie.push(p);
  }
  return sortie;
}

describe("BreadcrumbList écrit en dur : liste blanche", () => {
  it("aucun fichier hors liste blanche", () => {
    const fautifs = fichiers(join(RACINE, "src"))
      .filter((f) => /["']@type["']\s*:\s*["']BreadcrumbList["']/.test(readFileSync(f, "utf8")))
      .map((f) => relative(RACINE, f).replaceAll("\\", "/"))
      .filter((f) => !LISTE_BLANCHE.has(f));
    expect(fautifs).toEqual([]);
  });
});

describe("buildBreadcrumbNode", () => {
  it("positions 1..n, @id sur la feuille, items tels que donnés", () => {
    const n = buildBreadcrumbNode([
      { name: "Accueil", url: `${SITE_URL}/fr` },
      { name: "Page", url: `${SITE_URL}/fr/page` },
    ]);
    expect(n["@type"]).toBe("BreadcrumbList");
    expect(n["@id"]).toBe(`${SITE_URL}/fr/page#breadcrumb`);
    expect(n.itemListElement.map((i) => i.position)).toEqual([1, 2]);
    expect(n.itemListElement[1]?.item).toBe(`${SITE_URL}/fr/page`);
  });
});

describe("/tour-france-ia", () => {
  const graphe = (jsonLdDuTour()["@graph"] as Array<Record<string, unknown>>).find(
    (n) => n["@type"] === "BreadcrumbList",
  ) as { itemListElement: Array<{ name: string; item: string }> };

  it("premier libellé « Accueil », dernier item = canonique sans /fr", () => {
    expect(graphe.itemListElement[0]?.name).toBe("Accueil");
    expect(graphe.itemListElement.at(-1)?.item).toBe(`${SITE_URL}${META.chemin}`);
    expect(META.chemin.startsWith("/fr")).toBe(false);
  });

  it("la page affiche le fil à partir de la même liste", () => {
    const src = readFileSync(join(RACINE, "src/app/tour-france-ia/page.tsx"), "utf8");
    expect(src).toMatch(/FIL_DU_TOUR/);
    expect(src).toMatch(/aria-label="Fil d'Ariane"/);
  });
});

describe("sources migrées vers le helper", () => {
  it("/appel passe par buildBreadcrumbJsonLd", () => {
    const src = readFileSync(join(RACINE, "src/app/[locale]/appel/page.tsx"), "utf8");
    expect(src).toMatch(/buildBreadcrumbJsonLd\(/);
  });
  it("le fondateur passe par buildBreadcrumbNode", () => {
    const src = readFileSync(join(RACINE, "src/lib/seo/fondateur-jsonld.ts"), "utf8");
    expect(src).toMatch(/buildBreadcrumbNode\(/);
  });
});
