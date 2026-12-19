import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Garde mémoire du conteneur worker (limité à 1 Go).
 *
 * Le graphe des imports STATIQUES depuis `src/server/queue/worker.ts` ne doit
 * atteindre ni `src/content/villes/index.ts` ni `src/content/villes/copy/**` :
 * ces fichiers portent ~24 Mo de textes. Les `import()` dynamiques et les
 * imports de types seuls sont ignorés (ils ne chargent rien au démarrage).
 */

const RACINE = process.cwd();
const ENTREE = "src/server/queue/worker.ts";
const INTERDIT_INDEX = "src/content/villes/index.ts";
const INTERDIT_COPY = "src/content/villes/copy/";

function sansCommentaires(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/[^\n]*/g, "$1");
}

/** Spécificateurs des imports/exports/effets STATIQUES (hors `type`). */
export function importsStatiques(code: string): string[] {
  const propre = sansCommentaires(code);
  const out: string[] = [];
  // import ... from "x" / export ... from "x" (multi-lignes), hors « import type » / « export type »
  const reFrom = /(?:^|\n)\s*(import|export)(\s+type\b)?\s*([^;'"]*?)\s*from\s*["']([^"']+)["']/g;
  for (const m of propre.matchAll(reFrom)) {
    if (m[2]) continue;
    out.push(m[4] as string);
  }
  // import d'effet : import "x"
  const reEffet = /(?:^|\n)\s*import\s*["']([^"']+)["']/g;
  for (const m of propre.matchAll(reEffet)) out.push(m[1] as string);
  return out;
}

function estFichier(p: string): boolean {
  return existsSync(p) && statSync(p).isFile();
}

function resoudre(depuis: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith("@/")) base = join(RACINE, "src", spec.slice(2));
  else if (spec.startsWith(".")) base = resolve(dirname(depuis), spec);
  else return null; // paquet npm ou module node
  for (const c of [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    join(base, "index.ts"),
    join(base, "index.tsx"),
  ]) {
    if (estFichier(c)) return c;
  }
  return null;
}

function relatif(p: string): string {
  return p.slice(RACINE.length + 1).replaceAll("\\", "/");
}

/** Parcours en largeur ; rend la chaîne d'imports vers le premier fichier interdit, sinon null. */
function chaineVersInterdit(): string[] | null {
  const depart = join(RACINE, ENTREE);
  const parent = new Map<string, string | null>([[depart, null]]);
  const file = [depart];
  while (file.length > 0) {
    const f = file.shift() as string;
    const rel = relatif(f);
    if (rel === INTERDIT_INDEX || rel.startsWith(INTERDIT_COPY)) {
      const chaine: string[] = [];
      for (let c: string | null = f; c; c = parent.get(c) ?? null) chaine.unshift(relatif(c));
      return chaine;
    }
    for (const spec of importsStatiques(readFileSync(f, "utf8"))) {
      const cible = resoudre(f, spec);
      if (cible && !parent.has(cible)) {
        parent.set(cible, f);
        file.push(cible);
      }
    }
  }
  return null;
}

describe("worker : aucun import statique vers les textes des villes", () => {
  it("l'analyseur d'imports distingue statique, type et dynamique", () => {
    const code = `
      import a from "@/a";
      import type { B } from "@/b";
      import { c,
        d } from "./c";
      export { e } from "./e";
      export type { F } from "./f";
      import "./effet";
      // import z from "@/commentaire";
      const x = await import("@/dynamique");
    `;
    expect(importsStatiques(code).sort()).toEqual(["./c", "./e", "./effet", "@/a"].sort());
  });

  it("le graphe statique depuis worker.ts n'atteint ni villes/index.ts ni villes/copy/", () => {
    const chaine = chaineVersInterdit();
    expect(chaine, chaine ? `Chaîne d'imports : ${chaine.join(" -> ")}` : "").toBeNull();
  });
});
