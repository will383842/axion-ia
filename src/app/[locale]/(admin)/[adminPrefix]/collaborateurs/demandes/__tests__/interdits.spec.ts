/**
 * @vitest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const FICHIERS = [
  "src/app/[locale]/(admin)/[adminPrefix]/collaborateurs/demandes/page.tsx",
  "src/app/[locale]/(admin)/[adminPrefix]/collaborateurs/demandes/[id]/page.tsx",
  "src/server/equipe/demandes/console.ts",
];

function sansCommentaires(s: string): string {
  return s.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
}

describe("interdits de la console des demandes (W29) [E3]", () => {
  for (const f of FICHIERS) {
    it(`${f} : ni moyenne, ni taux, ni classement, ni « ouvert », ni retard`, () => {
      const src = sansCommentaires(readFileSync(join(RACINE, f), "utf8"));
      expect(src).not.toMatch(/\b(moyenne|taux|classement|en retard|non traitée)\b/);
      expect(src).not.toContain('"ouvert"');
    });
    it(`${f} : aucun envoi ni Telegram`, () => {
      const src = sansCommentaires(readFileSync(join(RACINE, f), "utf8"));
      expect(src).not.toMatch(/enqueueEmail|sendEmail|telegram/i);
    });
  }
  it("aucun tri ni export sur « Déclarée »", () => {
    for (const f of FICHIERS) {
      const src = sansCommentaires(readFileSync(join(RACINE, f), "utf8"));
      expect(src).not.toMatch(/(sort|orderBy)[^\n]*declar|declar[^\n]*(sort|orderBy)/i);
    }
  });
});
