// @vitest-environment node
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const lire = (p: string) => readFileSync(path.join(process.cwd(), p), "utf8");
const EXCLUSIONS = [
  "./*/(admin)/**",
  "./apporteur/**",
  "./formateur/**",
  "./questionnaire/**",
  "../features/admin-*/**",
  "../components/admin/**",
];
const EXCLU =
  /^src\/(app\/(\[locale\]\/\(admin\)|apporteur|formateur|questionnaire)\/|features\/admin-|components\/admin\/)/;
const IMPORT =
  /(?:^|\n)\s*(?:import|export)\s+(?!type\s)[^'";]*?from\s*["']([^"']+)["']|import\(\s*(?:\/\*.*?\*\/\s*)?["']([^"']+)["']|(?:^|\n)import\s+["']([^"']+)["']/g;

function resoudre(depuis: string, spec: string): string | null {
  const base = spec.startsWith("@/")
    ? `src/${spec.slice(2)}`
    : spec.startsWith(".")
      ? path.posix.join(path.posix.dirname(depuis), spec)
      : null;
  if (!base) return null;
  for (const c of [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`, base]) {
    if (/\.tsx?$/.test(c) && existsSync(c) && statSync(c).isFile()) return c;
  }
  return null;
}

/** Fichiers atteints par les routes qui chargent `public.css` seule. */
function atteintsParLesPagesPubliques(): string[] {
  const pile = (readdirSync("src/app/[locale]", { recursive: true }) as string[])
    .map((f) => `src/app/[locale]/${f.split(path.sep).join("/")}`)
    .filter((f) => /\/(page|layout|template|error|not-found|loading|default)\.tsx$/.test(f))
    .filter((f) => !/\/(\(admin\)|\(console-contenus\)|__tests__)\//.test(f));
  const vus = new Set(pile);
  while (pile.length > 0) {
    const f = pile.pop()!;
    for (const m of lire(f).matchAll(IMPORT)) {
      const cible = resoudre(f, (m[1] ?? m[2] ?? m[3])!);
      if (cible && !vus.has(cible)) {
        vus.add(cible);
        pile.push(cible);
      }
    }
  }
  return [...vus];
}

describe("feuille publique sans les écrans authentifiés (H7 L2)", () => {
  it("public.css reprend globals.css et exclut les dossiers authentifiés", () => {
    const css = lire("src/app/public.css");
    expect(css).toContain('@import "./globals.css";');
    for (const e of EXCLUSIONS) expect(css).toContain(`@source not "${e}";`);
    expect(css).not.toContain('@source not "../components/espace-formateur');
  });

  it("le layout public charge public.css, la console garde la feuille complète", () => {
    expect(lire("src/app/[locale]/layout.tsx")).toContain('import "../public.css";');
    for (const layout of [
      "src/app/[locale]/(admin)/[adminPrefix]/layout.tsx",
      "src/app/[locale]/(console-contenus)/[adminPrefix]/contenus/layout.tsx",
    ]) {
      const s = lire(layout);
      expect(s).toContain('import "@/app/globals.css";');
      expect(s.indexOf("@/app/globals.css")).toBeLessThan(s.indexOf('import "@/app/admin.css";'));
    }
    for (const espace of ["apporteur", "formateur", "questionnaire"]) {
      expect(lire(`src/app/${espace}/layout.tsx`)).toContain('import "../globals.css";');
    }
  });

  it("aucune page publique n'atteint un fichier exclu qui porte des classes", () => {
    const atteints = atteintsParLesPagesPubliques();
    expect(atteints.length).toBeGreaterThan(1000);
    expect(atteints.filter((f) => EXCLU.test(f) && lire(f).includes("className"))).toEqual([]);
  });
});
