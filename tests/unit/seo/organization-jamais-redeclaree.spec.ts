/**
 * L'entreprise est déclarée une seule fois (corr-entite-graphe) : le layout émet l'entité
 * `/#organization` complète ; toute autre page y renvoie par `{ "@id": ... }`.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = "src/app";

function fichiers(dossier: string): string[] {
  return readdirSync(dossier).flatMap((nom) => {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) return fichiers(chemin);
    return /\.(ts|tsx)$/.test(nom) && !/\.(spec|test)\./.test(nom) && !chemin.includes("__tests__")
      ? [chemin]
      : [];
  });
}

/** Objets littéraux `{ "@type": "Organization", ... "@id": ".../#organization" ... }` à plus d'une clé. */
function redeclarations(source: string): number {
  let compte = 0;
  const motif = /"@type":\s*"Organization"/g;
  for (const m of source.matchAll(motif)) {
    let debut = m.index!;
    while (debut > 0 && source[debut] !== "{") debut--;
    let profondeur = 0;
    let fin = debut;
    for (; fin < source.length; fin++) {
      if (source[fin] === "{") profondeur++;
      else if (source[fin] === "}" && --profondeur === 0) break;
    }
    const objet = source.slice(debut, fin + 1);
    if (/"@id":\s*`?[^,\n]*\/#organization`?/.test(objet)) compte++;
  }
  return compte;
}

describe("Organization jamais redéclarée hors du layout", () => {
  const exclus = (f: string) => /(^|\/)layout\.tsx$/.test(f);
  const cibles = fichiers(RACINE).filter((f) => !exclus(f));

  it("aucun nœud Organization avec @id /#organization et d'autres propriétés", () => {
    const fautifs = cibles.filter((f) => redeclarations(readFileSync(f, "utf8")) > 0);
    expect(fautifs).toEqual([]);
  });

  it("/presse/[slug] ne déclare pas de seconde WebPage en littéral", () => {
    const source = readFileSync("src/app/[locale]/presse/[slug]/page.tsx", "utf8");
    expect(source).not.toMatch(/"@type":\s*"WebPage"/);
  });

  it("/contact : le point de contact ne vise que la France", () => {
    const source = readFileSync("src/app/[locale]/contact/page.tsx", "utf8");
    expect(source).toContain('areaServed: ["FR"]');
    expect(source).not.toContain('"EU"]');
  });
});
