import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

// Décision de Will (09/12/2026) : ne plus jamais écrire « depuis 2023 » (ni équivalent) à propos
// de Williams Jullin ou d'Axion-IA.com. Ce garde parcourt la zone apporteurs et échoue si une
// formule interdite réapparaît. Exclus : supports/reseaux (autre chantier), ce fichier lui-même.
const RACINE = process.cwd();
const ZONES = ["src/features/apporteurs-reseau", "docs/chantiers/supports-apporteurs"];
const EXCLUS = [
  `supports${sep}reseaux`,
  "aucune-anciennete-2023.spec.ts",
  "fiches-mots-interdits-rendu.spec.tsx",
];
const EXT = /\.(ts|tsx|md|mdx|json|html|txt)$/;
const INTERDITES: RegExp[] = [
  /depuis\s+2023/i,
  /since\s+2023/i,
  /2023\s*[-–—]\s*2025/,
  /\b23\s+ans\b/i,
  /en\s+IA\s+depuis/i,
];

function fichiers(dir: string): string[] {
  let out: string[] = [];
  let noms: string[];
  try {
    noms = readdirSync(dir);
  } catch {
    return out;
  }
  for (const n of noms) {
    const p = join(dir, n);
    if (EXCLUS.some((e) => p.includes(e))) continue;
    if (statSync(p).isDirectory()) out = out.concat(fichiers(p));
    else if (EXT.test(n)) out.push(p);
  }
  return out;
}

describe("aucune ancienneté « 2023 » dans la zone apporteurs", () => {
  const liste = ZONES.flatMap((z) => fichiers(join(RACINE, z)));

  it("la zone est bien parcourue", () => {
    expect(liste.length).toBeGreaterThan(50);
  });

  it("aucune formule interdite", () => {
    const fautes: string[] = [];
    for (const f of liste) {
      readFileSync(f, "utf8")
        .split("\n")
        .forEach((l, i) => {
          if (INTERDITES.some((re) => re.test(l))) fautes.push(`${relative(RACINE, f)}:${i + 1}`);
        });
    }
    expect(fautes).toEqual([]);
  });
});
