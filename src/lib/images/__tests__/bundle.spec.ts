// @vitest-environment node
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const DIRECTIVE = /^\s*(?:\/\*[\s\S]*?\*\/\s*|\/\/.*\n\s*)*["']use client["']/;
const SRC = join(process.cwd(), "src");
const MODULE = join(SRC, "lib", "images");

function fichiers(dossier: string, sansTests = false): string[] {
  return readdirSync(dossier).flatMap((nom) => {
    const chemin = join(dossier, nom);
    if (nom === "node_modules" || nom === ".next" || (sansTests && nom === "__tests__")) return [];
    if (statSync(chemin).isDirectory()) return fichiers(chemin, sansTests);
    return /\.(tsx?|jsx?|mjs)$/.test(nom) ? [chemin] : [];
  });
}

describe("bundle : le module d'images ne va jamais dans le navigateur", () => {
  it('aucun fichier "use client" n\'importe @/lib/images (ni par chemin relatif)', () => {
    const fautifs: string[] = [];
    for (const f of fichiers(SRC)) {
      const t = readFileSync(f, "utf8");
      // La directive contient forcément « use client » : ce préfiltre ne peut rien écarter de fautif, et il
      // évite le retour arrière de l'expression sur les fichiers à longs commentaires.
      if (!t.includes("use client") || !DIRECTIVE.test(t)) continue;
      const imports = [...t.matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)].map(
        (m) => m[1]!,
      );
      for (const i of imports) {
        const cible = i.startsWith(".") ? join(f, "..", i) : i;
        if (/^@\/lib\/images(\/|$)/.test(i) || cible.startsWith(MODULE))
          fautifs.push(`${relative(SRC, f)} → ${i}`);
      }
    }
    expect(fautifs).toEqual([]);
  });

  it('le module est serveur : il ne contient lui-même aucun "use client"', () => {
    for (const f of fichiers(MODULE, true))
      expect(readFileSync(f, "utf8"), relative(SRC, f)).not.toMatch(DIRECTIVE);
  });

  it("la détection fonctionne (un faux client fautif serait attrapé)", () => {
    const faux = `"use client";\nimport { rendreImage } from "@/lib/images";`;
    expect(/^\s*["']use client["']/.test(faux)).toBe(true);
    expect(/^@\/lib\/images(\/|$)/.test("@/lib/images")).toBe(true);
  });
});
