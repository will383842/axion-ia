// Test d'architecture : aucune purge de données de personnes. Ni la lecture de l'interrupteur, ni le
// comptage à blanc ne peuvent atteindre une suppression ou une écriture de données.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = join(__dirname, "..");
const FICHIERS = ["purge-rgpd.ts", "purge-rgpd-etape.ts"];

function sansCommentaires(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

describe("la purge RGPD des apporteurs est neutralisée", () => {
  for (const f of FICHIERS) {
    const code = sansCommentaires(readFileSync(join(RACINE, f), "utf8"));
    it(`${f} : aucun delete, deleteMany, update, create ni SQL brut`, () => {
      expect(code).not.toMatch(/\.(delete|deleteMany|update|updateMany|create|upsert)\s*\(/);
      expect(code).not.toMatch(/\$executeRaw|\$queryRaw|\$transaction/);
    });
  }
  it("purge-rgpd.ts : la lecture de l'interrupteur rend toujours null, sans lire l'environnement", () => {
    const code = sansCommentaires(readFileSync(join(RACINE, "purge-rgpd.ts"), "utf8"));
    const i = code.indexOf("export function modePurgeRgpd");
    const corps = code.slice(i, code.indexOf("}", i));
    expect(corps).toContain("return null");
    expect(corps).not.toContain("process.env");
  });
  it("purge-rgpd.ts : aucune fonction d'effacement ne subsiste", () => {
    const code = readFileSync(join(RACINE, "purge-rgpd.ts"), "utf8");
    expect(code).not.toContain("purgerUnApporteur");
    expect(code).not.toContain("retirerPageEquipeDeLApporteur");
  });
});
