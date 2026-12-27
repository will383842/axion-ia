/** Aucun module « use client » dans le dossier, ni atteint depuis la route (même idée que `pages-socle.spec.tsx`). */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { DOSSIER, RACINE } from "./essais";

const fichiers = (d: string): string[] =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) => {
    const p = join(d, e.name);
    if (e.isDirectory()) return e.name === "__tests__" ? [] : fichiers(p);
    return /\.tsx?$/.test(e.name) ? [p] : [];
  });

const code = (f: string) => readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
const porteUseClient = (src: string) => /^\s*["']use client["']/.test(src);
const estClient = (f: string) => porteUseClient(code(f));

function cible(depuis: string, spec: string): string | null {
  const base = spec.startsWith("@/")
    ? join(RACINE, "src", spec.slice(2))
    : spec.startsWith(".")
      ? resolve(dirname(depuis), spec)
      : null;
  if (!base) return null;
  return (
    [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")].find(
      (p) => existsSync(p) && statSync(p).isFile(),
    ) ?? null
  );
}

/** Modules du dépôt atteints (imports statiques et à la demande ; les `import type` sont ignorés). */
function atteints(entrees: string[]): Set<string> {
  const vus = new Set<string>();
  const file = [...entrees];
  while (file.length > 0) {
    const f = file.pop()!;
    if (vus.has(f)) continue;
    vus.add(f);
    const src = code(f).replace(/\b(import|export)\s+type\b[^;]*;/g, "");
    for (const m of src.matchAll(/(?:from\s*|import\s*\(\s*|^\s*import\s*)["']([^"'`$]+)["']/gm)) {
      const c = cible(f, m[1]!);
      if (c && /\.tsx?$/.test(c)) file.push(c);
    }
  }
  return vus;
}

const route = join(RACINE, "src/app/[locale]/devenir-commercial-ia/guide/[slug]/page.tsx");
const aLaRoute = [route, ...fichiers(DOSSIER).filter((f) => !f.endsWith("controle.ts"))];

describe("aucun JavaScript client", () => {
  it("le détecteur voit un module client", () => {
    expect(porteUseClient('"use client";\nexport const A = 1;')).toBe(true);
    expect(porteUseClient("export const A = 1;")).toBe(false);
  });

  it("aucun « use client » dans le dossier ni dans la route", () => {
    expect(aLaRoute.filter(estClient)).toEqual([]);
  });

  it("aucun module client du dépôt atteint depuis la route, hors aperçu administrateur", () => {
    // L'aperçu (`@/lib/refonte/apercu`, donc `@/auth`) est serveur ; il ne porte pas « use client ».
    expect([...atteints(aLaRoute)].filter(estClient)).toEqual([]);
  });

  it("aucun paquet qui mène à du code client", () => {
    for (const f of aLaRoute) {
      expect(code(f), f).not.toMatch(/from\s*["'](next\/link|next\/script|next\/image)["']/);
    }
  });

  it("la route ne charge le dossier qu'à la demande", () => {
    expect(code(route)).not.toMatch(/^\s*import\s[^;]*?from\s*["']@\/features/m);
  });

  it("aucune page n'importe le contrôle (fichiers lus sur disque)", () => {
    for (const f of aLaRoute) expect(code(f), f).not.toMatch(/from\s*["']\.\.?\/controle["']/);
  });
});
