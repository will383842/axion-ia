/** Le worker tourne sous `tsx`, hors de Next : aucun module de sa chaîne ne doit importer `server-only`. */
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = resolve(__dirname, "../../..");
const DEPART = resolve(SRC, "server/queue/workers/pages-apporteurs-vagues-worker.ts");

function resoudre(depuis: string, spec: string): string | null {
  const base = spec.startsWith("@/")
    ? resolve(SRC, spec.slice(2))
    : spec.startsWith(".")
      ? resolve(dirname(depuis), spec)
      : null;
  if (!base) return null;
  for (const c of [`${base}.ts`, `${base}.tsx`, resolve(base, "index.ts"), base])
    if (existsSync(c) && /\.(ts|tsx)$/.test(c)) return c;
  return null;
}

describe("le worker des pages d'apporteurs", () => {
  it("n'atteint aucun module `server-only`, ni les contenus des pages", () => {
    const vus = new Set<string>();
    const fautifs: string[] = [];
    const pile = [DEPART];
    while (pile.length) {
      const f = pile.pop()!;
      if (vus.has(f)) continue;
      vus.add(f);
      const src = readFileSync(f, "utf8");
      if (/^\s*import\s+["']server-only["']/m.test(src)) fautifs.push(f.replace(`${SRC}/`, ""));
      // Les imports de types sont effacés à l'exécution.
      for (const m of src.matchAll(
        /(?<!import type [^;]*)(?:\bfrom|\bimport)\s*\(?\s*["']([^"']+)["']/g,
      )) {
        const r = resoudre(f, m[1]!);
        if (r) pile.push(r);
      }
    }
    // Windows écrit les chemins avec des barres inverses.
    const chemins = [...vus].map((f) => f.replaceAll("\\", "/"));
    expect(vus.size).toBeGreaterThan(15);
    expect(chemins.some((f) => f.endsWith("pages-apporteurs/horloge.ts"))).toBe(true);
    expect(chemins.filter((f) => /pages-apporteurs\/publication\.ts$/.test(f))).toEqual([]);
    expect(fautifs).toEqual([]);
  });
});
