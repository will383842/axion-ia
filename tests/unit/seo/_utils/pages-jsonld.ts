/**
 * Analyse STATIQUE du JSON-LD d'une page : on suit les imports locaux (`@/…` et relatifs)
 * jusqu'à une profondeur bornée et on relève les générateurs et types de JSON-LD cités.
 * Aucun rendu, aucune base : rapide et déterministe, mais borné aux appels visibles dans la source.
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";

export const RACINE = join(__dirname, "..", "..", "..", "..");
const SRC = join(RACINE, "src");

function resoudre(depuis: string, spec: string): string | null {
  const base = spec.startsWith("@/")
    ? join(SRC, spec.slice(2))
    : spec.startsWith(".")
      ? join(dirname(depuis), spec)
      : null;
  if (!base) return null;
  for (const c of [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    join(base, "index.ts"),
    join(base, "index.tsx"),
  ]) {
    if (existsSync(c) && statSync(c).isFile()) return c;
  }
  return null;
}

const sansCommentaires = (s: string) =>
  s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

/**
 * On ne descend pas dans les bibliothèques de générateurs elles-mêmes : leurs types sont
 * ceux de TOUS les générateurs, pas ceux de la page. Seuls les APPELS comptent.
 */
const EXCLUS =
  /(?:\.(?:spec|test)\.|\/generated\/|\/src\/lib\/seo(?:\.ts$|\/)|\/src\/server\/reviews\/jsonld\.ts$)/;

/** Fichiers atteignables depuis `entree` (imports statiques et `import()`), profondeur bornée. */
export function fichiersAtteignables(entree: string, profondeur = 3): string[] {
  const vus = new Set<string>();
  const suivre = (f: string, reste: number) => {
    if (vus.has(f)) return;
    vus.add(f);
    if (reste === 0) return;
    const src = sansCommentaires(readFileSync(f, "utf8"));
    for (const m of src.matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)) {
      const cible = resoudre(f, m[1] ?? "");
      if (cible && !EXCLUS.test(cible)) suivre(cible, reste - 1);
    }
  };
  suivre(entree, profondeur);
  return [...vus];
}

export interface SignauxJsonLd {
  readonly generateurs: ReadonlySet<string>;
  readonly typesLitteraux: ReadonlySet<string>;
  readonly aUneBalise: boolean;
}

/** Les `build…JsonLd` appelés et les `"@type": "X"` écrits à la main dans l'ensemble des fichiers. */
export function signauxJsonLd(fichiers: readonly string[]): SignauxJsonLd {
  const generateurs = new Set<string>();
  const typesLitteraux = new Set<string>();
  let aUneBalise = false;
  for (const f of fichiers) {
    const src = sansCommentaires(readFileSync(f, "utf8"));
    for (const m of src.matchAll(/\b(build[A-Za-z]*JsonLd[A-Za-z]*)\s*\(/g))
      generateurs.add(m[1] ?? "");
    for (const m of src.matchAll(/["']?@type["']?\s*:\s*["']([A-Za-z]+)["']/g))
      typesLitteraux.add(m[1] ?? "");
    if (/<JsonLd(?:Graph)?\b|application\/ld\+json/.test(src)) aUneBalise = true;
  }
  return { generateurs, typesLitteraux, aUneBalise };
}

export const typesAnnonces = (s: SignauxJsonLd): Set<string> => {
  const t = new Set(s.typesLitteraux);
  const carte: Record<string, string> = {
    buildBreadcrumbJsonLd: "BreadcrumbList",
    buildFaqJsonLd: "FAQPage",
    buildCourseJsonLd: "Course",
    buildOrganizationJsonLd: "Organization",
    buildLocalBusinessJsonLd: "LocalBusiness",
    buildWebPageJsonLd: "WebPage",
  };
  for (const g of s.generateurs) if (carte[g]) t.add(carte[g]);
  return t;
};
