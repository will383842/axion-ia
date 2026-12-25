// Recette lot 5, point 11 : les titres d'onglet de l'espace apporteur et des écrans apporteurs de la console
// disent « Axion-IA.com », jamais « Axion-IA » seul (ni « Axion IA »).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINES = [
  join(process.cwd(), "src/app/apporteur"),
  join(process.cwd(), "src/app/[locale]/(admin)/[adminPrefix]/apporteurs"),
];

function fichiers(dossier: string, sortie: string[] = []): string[] {
  for (const nom of readdirSync(dossier)) {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) {
      if (nom !== "__tests__" && nom !== "node_modules") fichiers(chemin, sortie);
    } else if (/(^|\/)(page|layout)\.tsx?$/.test(chemin)) sortie.push(chemin);
  }
  return sortie;
}

describe("titres d'onglet des écrans apporteurs", () => {
  it("aucun `title` ne porte « Axion-IA » sans « .com » (ni « Axion IA »)", () => {
    const fautes: string[] = [];
    for (const racine of RACINES) {
      for (const f of fichiers(racine)) {
        const source = readFileSync(f, "utf8");
        // Les chaînes de `title: "…"`, `title: { absolute: "…" }` et `title: \`…\``.
        for (const m of source.matchAll(
          /\btitle:\s*(?:\{\s*absolute:\s*)?(["'`])((?:(?!\1).)*)\1/g,
        )) {
          const titre = m[2] ?? "";
          if (/Axion[- ]IA(?!\.com)/.test(titre)) fautes.push(`${f} : ${titre}`);
        }
      }
    }
    expect(fautes).toEqual([]);
  });
});
