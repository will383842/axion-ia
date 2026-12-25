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
  "src/server/equipe/demandes/file-appels.ts",
  "src/components/admin/collaborateurs/FileAppels.tsx",
];

/** L'écran « À appeler maintenant » : lecture seule, rien par apporteur, rien côté client. */
const FICHIERS_APPELS = [
  "src/server/equipe/demandes/file-appels.ts",
  "src/components/admin/collaborateurs/FileAppels.tsx",
];

function sansCommentaires(s: string): string {
  return s.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
}

describe("interdits de la console des demandes (W29) [E3]", () => {
  for (const f of FICHIERS) {
    it(`${f} : ni moyenne, ni taux, ni classement, ni « ouvert », ni retard`, () => {
      // Seule exception (AU21-A) : le résumé du bloc « Demandes de test » compte les rappels CLIENT
      // dépassés, pour qu'une vraie demande mal classée ne perde pas le sien. Rien par apporteur.
      const src = sansCommentaires(readFileSync(join(RACINE, f), "utf8")).replace(
        "`, dont ${testsEnRetard} en retard`",
        "",
      );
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

  describe("écran « À appeler maintenant » (console_appels)", () => {
    for (const f of FICHIERS_APPELS) {
      // « chez_apporteur » nomme une section, pas un classement : il est retiré avant la recherche.
      const src = () =>
        sansCommentaires(readFileSync(join(RACINE, f), "utf8")).replace(
          /chez_?apporteur|chezApporteur/gi,
          "chez",
        );
      it(`${f} : aucun total, tri, filtre ni regroupement par apporteur`, () => {
        expect(src()).not.toMatch(/(sort|orderBy|groupBy)[^\n]*(apporteur|prenom|firstName)/i);
        expect(src()).not.toMatch(/(apporteur|prenom|firstName)[^\n]*(sort|orderBy|groupBy)\b/i);
        expect(src()).not.toMatch(/\b(total|totaux|par apporteur|par collaborateur)\b/i);
      });
      it(`${f} : aucune écriture, aucun JavaScript client`, () => {
        expect(src()).not.toMatch(/\.(create|update|updateMany|upsert|delete|deleteMany)\(/);
        expect(src()).not.toMatch(/["']use (client|server)["']/);
        expect(src()).not.toMatch(/\b(useState|useEffect|onClick|<form|<input)\b/);
      });
    }
    it("la lecture ne sélectionne aucune colonne chiffrée du journal d'appels (note, personne jointe, motif)", () => {
      const src = sansCommentaires(
        readFileSync(join(RACINE, "src/server/equipe/demandes/file-appels.ts"), "utf8"),
      );
      expect(src).not.toMatch(/\b(personneJointe|controleMotif|motifSansSuite)\b/);
      expect(src).not.toMatch(/\bnote:\s*true/);
    });
    it("page.tsx : une seule ligne choisit l'écran selon l'interrupteur", () => {
      const src = readFileSync(join(RACINE, FICHIERS[0] as string), "utf8");
      expect(src.match(/EcranAppels/g)?.length).toBe(2);
      expect(src).toContain("CLES_EQUIPE.consoleAppels");
    });
  });
});
