/**
 * Une page du site existe-t-elle dans le code ? (lot 6, contrôle des pages réelles de la chaîne.)
 *
 * Copie TypeScript de `pageExiste` de `scripts/contenu/titres-2027-vers-ts.mjs` : le worker
 * (Dockerfile.worker) ne copie pas `scripts/`, `src/` ne doit donc rien en importer. Le test
 * `page-existe.test.ts` garde les deux versions d'accord. Lecture synchrone des sources sous
 * `process.cwd()` (comme `sourcesRoutesPresentes`) ; à n'appeler que si `src/app` est présent.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

function lire(racine: string, ...morceaux: string[]): string {
  return readFileSync(join(racine, ...morceaux), "utf8");
}

function slugsSecteurs(racine: string): Set<string> {
  const t = lire(racine, "src/content/sectors.ts");
  return new Set([...t.matchAll(/^\s+slug: "([a-z_]+)",/gm)].map((m) => m[1] as string));
}

/**
 * Page statique = un `page.tsx` au chemin ; trois familles dynamiques (secteurs, fonctions
 * d'automatisation, glossaire) sont vérifiées contre leur source.
 */
export function pageExiste(chemin: string, racine: string = process.cwd()): boolean {
  const segments = chemin
    .replace(/^\/fr\/?/, "")
    .split("/")
    .filter(Boolean);
  if (segments.length === 0) return true;
  if (existsSync(join(racine, "src/app/[locale]", ...segments, "page.tsx"))) return true;
  const [tete, ...reste] = segments;
  if (tete === "secteurs" && reste.length === 1)
    return slugsSecteurs(racine).has(reste[0] as string);
  if (tete === "implementation" && reste[0] === "par-fonction" && reste.length === 2) {
    return lire(racine, "src/content/automatisations.ts").includes(
      `pathFr: "/implementation/par-fonction/${reste[1]}"`,
    );
  }
  if (tete === "glossaire" && reste.length === 1) {
    const dossier = join(racine, "src/content/glossaire-reference");
    return readdirSync(dossier)
      .filter((f) => f.endsWith(".ts"))
      .some((f) => readFileSync(join(dossier, f), "utf8").includes(`slug: "${reste[0]}"`));
  }
  return false;
}
