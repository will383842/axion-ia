import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  ROUTES_AVEC_INFOGRAPHIES,
  estRouteAvecInfographies,
} from "../../../src/server/epingles/routes-avec-infographies";
import { CHEMINS_GRENOBLE_AUTORISES } from "../../../src/server/epingles/mots-interdits-envoi";
import { VILLES_INDEXEES_SLUGS } from "../../../src/content/villes/villes-indexees";
import { VILLES as ALL_VILLES } from "../../../src/content/villes";

const COMPOSANT =
  /import\s*\{[^}]*\bInfographiesDeLaPage\b[^}]*\}\s*from\s*["']@\/components\/epingles\/InfographiesDeLaPage["']/;

function lire(chemin: string): string | null {
  const p = join(process.cwd(), chemin);
  return existsSync(p) ? readFileSync(p, "utf8") : null;
}

function resoudre(spec: string): string | null {
  if (!spec.startsWith("@/")) return null;
  const base = `src/${spec.slice(2)}`;
  for (const c of [`${base}.tsx`, `${base}.ts`, `${base}/index.tsx`])
    if (existsSync(join(process.cwd(), c))) return c;
  return null;
}

/** Vrai si la page importe le composant, ou importe un fichier `@/…` qui l'importe. */
function importeLeComposant(fichier: string): boolean {
  const code = lire(fichier);
  if (!code) return false;
  if (COMPOSANT.test(code)) return true;
  for (const m of code.matchAll(/from\s*["'](@\/[^"']+)["']/g)) {
    const cible = resoudre(m[1]!);
    const sous = cible ? lire(cible) : null;
    if (sous && COMPOSANT.test(sous)) return true;
  }
  return false;
}

const COMPOSANT =
  /import\s*\{[^}]*\bInfographiesDeLaPage\b[^}]*\}\s*from\s*["']@\/components\/epingles\/InfographiesDeLaPage["']/;

function lire(chemin: string): string | null {
  const p = join(process.cwd(), chemin);
  return existsSync(p) ? readFileSync(p, "utf8") : null;
}

function resoudre(spec: string): string | null {
  if (!spec.startsWith("@/")) return null;
  const base = `src/${spec.slice(2)}`;
  for (const c of [`${base}.tsx`, `${base}.ts`, `${base}/index.tsx`])
    if (existsSync(join(process.cwd(), c))) return c;
  return null;
}

/** Vrai si la page importe le composant, ou importe un fichier `@/…` qui l'importe. */
function importeLeComposant(fichier: string): boolean {
  const code = lire(fichier);
  if (!code) return false;
  if (COMPOSANT.test(code)) return true;
  for (const m of code.matchAll(/from\s*["'](@\/[^"']+)["']/g)) {
    const cible = resoudre(m[1]!);
    const sous = cible ? lire(cible) : null;
    if (sous && COMPOSANT.test(sous)) return true;
  }
  return false;
}

describe("ROUTES_AVEC_INFOGRAPHIES (liste fermée de départ)", () => {
  it("chaque entrée désigne une page qui existe", () => {
    for (const r of ROUTES_AVEC_INFOGRAPHIES)
      expect(existsSync(join(process.cwd(), r.fichierPage)), r.fichierPage).toBe(true);
  });
  it("tous les motifs sont FR, sans slash final ni doublon", () => {
    const m = ROUTES_AVEC_INFOGRAPHIES.map((r) => r.motif);
    expect(new Set(m).size).toBe(m.length);
    for (const x of m) expect(x).toMatch(/^\/fr(\/[a-z0-9\-[\]]+)+$/);
  });
  it("reconnaît les pages du plan § 3.2", () => {
    for (const c of [
      "/fr/secteurs",
      "/fr/secteurs/btp_immobilier",
      "/fr/formations/secteurs",
      "/fr/blog/un-article-quelconque",
      "/fr/implementation",
      "/fr/implementation/agents",
      "/fr/implementation/par-fonction",
      "/fr/implementation/par-fonction/service-client",
      "/fr/sites-web-augmentes/chatbot-rag",
      "/fr/roi",
      "/fr/a-propos",
      "/fr/equipe/williams",
      "/fr/journee-ia",
      // S-6
      "/fr/guides/un-guide-quelconque",
      "/fr/glossaire/un-terme",
      "/fr/implantations/auvergne-rhone-alpes/lyon",
      "/fr/implantations/auvergne-rhone-alpes/grenoble",
    ])
      expect(estRouteAvecInfographies(c), c).toBe(true);
  });
  it("S-6 : les villes sans fiche locale indexée restent hors liste", () => {
    const hors = ALL_VILLES.map((v) => v.slug).find((s) => !VILLES_INDEXEES_SLUGS.includes(s));
    expect(hors).toBeTruthy();
    expect(estRouteAvecInfographies(`/fr/implantations/auvergne-rhone-alpes/${hors}`)).toBe(false);
    expect(estRouteAvecInfographies("/fr/implantations/auvergne-rhone-alpes")).toBe(false);
    expect(estRouteAvecInfographies("/fr/guides")).toBe(false);
    expect(estRouteAvecInfographies("/fr/glossaire")).toBe(false);
  });
  it("S-6 : secteur × activité n'est pas listé (301 vers le pilier depuis le 2026-12-02)", () => {
    expect(estRouteAvecInfographies("/fr/secteurs/btp_immobilier/audit")).toBe(false);
  });
  it("S-6 : le nom de la ville d'origine n'est autorisé que sur sa propre page", () => {
    expect(CHEMINS_GRENOBLE_AUTORISES).toEqual(["/fr/implantations/auvergne-rhone-alpes/grenoble"]);
    for (const c of CHEMINS_GRENOBLE_AUTORISES) expect(estRouteAvecInfographies(c)).toBe(true);
  });
  it("refuse les pages hors liste, les valeurs inconnues, EN et les personas", () => {
    for (const c of [
      "/fr",
      "/fr/secteurs/inconnu",
      "/fr/secteurs/btp_immobilier/audit",
      "/fr/implementation/par-fonction/inconnu",
      "/fr/equipe/une-persona",
      "/en/roi",
      "/fr/roi/",
      "/fr/blog",
      "/fr/blog/Majuscule",
    ])
      expect(estRouteAvecInfographies(c), c).toBe(false);
  });
  // S-3 : chaque page listée porte le composant — directement, ou par un pied commun (une
  // seule marche d'import : les 9 sous-pages `implementation/<x>` passent par
  // `ImplementationSubPageExtras`, qui porte le bloc pour les neuf).
  it("chaque page.tsx listée importe InfographiesDeLaPage (S-3)", () => {
    for (const r of ROUTES_AVEC_INFOGRAPHIES)
      expect(importeLeComposant(r.fichierPage), r.fichierPage).toBe(true);
  });
});
