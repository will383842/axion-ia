// @vitest-environment node
// Garde : une route /api/og/<famille> qui existe doit avoir un appelant. Constat du 2026-12-16 :
// /implantations/<région>/<ville> déclarait l'image par défaut alors que /api/og/ville/<slug> existait.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const SRC = join(RACINE, "src");
const OG = join(SRC, "app/api/og");

const PAGE_VILLE = readFileSync(
  join(SRC, "app/[locale]/implantations/[region]/[ville]/page.tsx"),
  "utf8",
);

const fichiers = (dossier: string): string[] =>
  readdirSync(dossier).flatMap((nom) => {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) return fichiers(chemin);
    return /\.(ts|tsx)$/.test(nom) ? [chemin] : [];
  });

const estTest = (chemin: string): boolean => /(__tests__|\.spec\.|\.test\.)/.test(chemin);

describe("la page ville porte sa carte dédiée", () => {
  it("og:image = /api/og/ville/<slug>, avec les dimensions de la carte (1200 × 675)", () => {
    expect(PAGE_VILLE).toMatch(/ogImage:\s*`\/api\/og\/ville\/\$\{ville\.slug\}`/);
    expect(PAGE_VILLE).toMatch(/ogImageWidth:\s*1200/);
    expect(PAGE_VILLE).toMatch(/ogImageHeight:\s*675/);
    expect(PAGE_VILLE).toMatch(/ogImageAlt:/);
  });
});

describe("chaque famille /api/og a au moins un appelant hors tests", () => {
  const familles = readdirSync(OG).filter((nom) => statSync(join(OG, nom)).isDirectory());
  const sources = fichiers(SRC).filter((f) => !estTest(f) && !f.startsWith(OG));

  it("recense des familles", () => {
    expect(familles).toContain("ville");
  });

  it.each(familles)("/api/og/%s est utilisée quelque part", (famille) => {
    const appelants = sources.filter((f) => readFileSync(f, "utf8").includes(`api/og/${famille}`));
    expect(appelants.map((f) => relative(RACINE, f))).not.toEqual([]);
  });
});
