/** Garde : le titre de chaque page du dossier apporteur écrit « Axion-IA.com » en entier. */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function pages(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n);
    return statSync(p).isDirectory() ? pages(p) : n === "page.tsx" ? [p] : [];
  });
}

describe("titres des pages du dossier apporteur", () => {
  const fichiers = pages(__dirname);
  it("il y a des pages à vérifier", () => expect(fichiers.length).toBeGreaterThan(10));
  it.each(fichiers.map((f) => [path.relative(__dirname, f), f]))("%s", (_nom, f) => {
    const titres = readFileSync(f!, "utf8")
      .split("\n")
      .filter((l) => /^\s*title: /.test(l));
    for (const t of titres) expect(t).not.toMatch(/Axion-IA(?!\.com)/);
  });
});
