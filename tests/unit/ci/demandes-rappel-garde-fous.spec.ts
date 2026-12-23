/**
 * @vitest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SOURCES = [
  "src/server/equipe/demandes/file-rappel.ts",
  "src/server/equipe/demandes/console.ts",
  "src/lib/equipe/etat-rappel.ts",
  "src/components/admin/collaborateurs/FileRappel.tsx",
  "src/components/admin/collaborateurs/RafraichirFile.tsx",
  "src/app/[locale]/(admin)/[adminPrefix]/collaborateurs/demandes/page.tsx",
];

function lire(f: string): string {
  return readFileSync(join(process.cwd(), f), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
}

describe("garde-fous de la file de rappel [DEM-1i]", () => {
  for (const f of SOURCES) {
    it(`${f} : aucun mot de mesure ou de classement`, () => {
      const src = lire(f);
      expect(src).not.toMatch(/\b(moyenne|taux|classement|palmar\w*)\b/);
      expect(src).not.toMatch(/en retard|non traitée/);
      expect(src).not.toContain('"ouvert"');
      // « rang » appliqué à une personne : jamais (l'ordre d'urgence de `etat-rappel` est un rang de phase).
      expect(src).not.toMatch(/\brang\b[^\n]*(personne|prenom|collaborat)/i);
    });
    it(`${f} : aucun Telegram`, () => {
      expect(lire(f)).not.toMatch(/notifications\/telegram|alerte-telegram/);
    });
  }
  it("le clic de la personne n'est jamais l'opérande d'un calcul de durée", () => {
    for (const f of SOURCES) {
      const src = lire(f);
      expect(src).not.toMatch(/rappelPersonneAt[^;\n]*(-|minutesOuvreesEntre|getTime)/);
      expect(src).not.toMatch(/(-|minutesOuvreesEntre|getTime)[^;\n]*rappelPersonneAt/);
    }
  });
  it("le type EtatRappel n'a aucune clé de délai hors les deux mesures d'Axion-IA.com", () => {
    const src = lire("src/lib/equipe/etat-rappel.ts");
    const bloc = /interface EtatRappel \{([\s\S]*?)\n\}/.exec(src)?.[1] ?? "";
    const cles = [...bloc.matchAll(/^\s*(\w+):/gm)].map((m) => m[1]!);
    for (const k of cles.filter((c) => /delai|minutes/i.test(c))) {
      expect(["minutesOuvreesRestantes", "minutesOuvreesTourAxion"]).toContain(k);
    }
  });
});
