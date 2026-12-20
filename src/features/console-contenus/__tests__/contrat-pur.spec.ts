import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";

// `contrat.ts` est importé par des composants client : il ne doit tirer, directement ou par
// réexport, ni prisma, ni server-only, ni PLAN_COMPLET (réservé au worker), ni next/cache.
const RACINE = join(process.cwd(), "src/features/console-contenus");
const INTERDITS = [
  "@/lib/prisma",
  "server-only",
  "plan-complet",
  "next/cache",
  "@/server/content-gen/plan-365/plan-365",
];

function resoudre(depuis: string, spec: string): string | null {
  const base = join(dirname(depuis), spec);
  for (const c of [`${base}.ts`, `${base}.tsx`, join(base, "index.ts")])
    if (existsSync(c)) return c;
  return null;
}

function parcourir(fichier: string, vus: Set<string>, fautes: string[]): void {
  if (vus.has(fichier)) return;
  vus.add(fichier);
  const code = readFileSync(fichier, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
  const re = /(?:^|\n)\s*(import|export)\s+(type\s+)?(?:[^"';]*?\sfrom\s+)?["']([^"']+)["']/g;
  for (const m of code.matchAll(re)) {
    const [, , typeSeul, spec] = m;
    if (typeSeul) continue; // un import de type disparaît à la compilation
    if (INTERDITS.some((i) => spec!.includes(i))) fautes.push(`${fichier} → ${spec}`);
    if (spec!.startsWith(".")) {
      const cible = resoudre(fichier, spec!);
      if (cible) parcourir(cible, vus, fautes);
    }
  }
}

describe("contrat.ts reste pur (importable côté client)", () => {
  it("n'atteint jamais prisma, server-only, PLAN_COMPLET ni next/cache", () => {
    const fautes: string[] = [];
    const vus = new Set<string>();
    parcourir(join(RACINE, "contrat.ts"), vus, fautes);
    expect(fautes).toEqual([]);
    expect(vus.size).toBeGreaterThan(3);
  });

  it("le parcours détecte bien une fuite (contrat-serveur.ts, lui, en a)", () => {
    const fautes: string[] = [];
    parcourir(join(RACINE, "contrat-serveur.ts"), new Set(), fautes);
    expect(fautes.length).toBeGreaterThan(0);
  });
});
