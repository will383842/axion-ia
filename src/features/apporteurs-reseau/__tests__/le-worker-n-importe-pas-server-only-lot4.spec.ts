// Le worker (tsx, hors de Next) charge `contact-auto.ts` : aucun module de sa chaîne d'imports ne
// doit importer `server-only` (Sentry AXION-IA-25). Parcours statique des imports (relatifs et `@/`).
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = resolve(__dirname, "../../..");
const DEPART = resolve(__dirname, "../contact-auto.ts");

function resoudre(depuis: string, spec: string): string | null {
  const base = spec.startsWith("@/")
    ? resolve(RACINE, spec.slice(2))
    : spec.startsWith(".")
      ? resolve(dirname(depuis), spec)
      : null;
  if (!base) return null;
  for (const c of [`${base}.ts`, `${base}.tsx`, resolve(base, "index.ts"), base]) {
    if (existsSync(c) && /\.(ts|tsx)$/.test(c)) return c;
  }
  return null;
}

function chaine(): { fichiers: string[]; fautifs: string[] } {
  const vus = new Set<string>();
  const fautifs: string[] = [];
  const pile = [DEPART];
  while (pile.length) {
    const f = pile.pop()!;
    if (vus.has(f)) continue;
    vus.add(f);
    const src = readFileSync(f, "utf8");
    if (/^\s*import\s+["']server-only["']/m.test(src)) fautifs.push(f.replace(`${RACINE}/`, ""));
    for (const m of src.matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)) {
      const r = resoudre(f, m[1]!);
      if (r) pile.push(r);
    }
  }
  return { fichiers: [...vus], fautifs };
}

describe("le worker n'importe pas server-only", () => {
  it("aucun module atteint depuis l'envoi automatique n'importe server-only", () => {
    const { fichiers, fautifs } = chaine();
    expect(fichiers.length).toBeGreaterThan(5);
    expect(fautifs).toEqual([]);
  });

  it("les trois fonctions sorties de presentations.ts vivent dans un module sans server-only", () => {
    const src = readFileSync(resolve(__dirname, "../reponse-presentation.ts"), "utf8");
    for (const nom of ["refusBienRecu", "construireEnvoisReponse", "appliquerReponse"]) {
      expect(src).toMatch(new RegExp(`export (async )?function ${nom}`));
    }
    expect(src).not.toMatch(/import\s+["']server-only["']/);
  });
});
