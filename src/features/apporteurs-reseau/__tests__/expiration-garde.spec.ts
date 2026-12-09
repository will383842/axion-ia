/**
 * Garde : l'expiration se décide DANS `lireDossierParLien` / `etatLienDossier` (refus serveur
 * partout). Aucun fichier de la route du dossier ne vérifie un jeton lui-même : il contournerait
 * l'expiration. Seuls `donnees.ts` et `journal-connexions.ts` appellent `jetonDossierValide`.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = join(__dirname, "..", "..", "..", "..");

function fichiers(dir: string, sortie: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) {
      if (n === "node_modules" || n === ".next") continue;
      fichiers(p, sortie);
    } else if (/\.(ts|tsx)$/.test(n) && !/\.spec\.tsx?$/.test(n)) sortie.push(p);
  }
  return sortie;
}

describe("jetonDossierValide n'est appelé que par les deux lecteurs", () => {
  const utilisateurs = fichiers(join(RACINE, "src")).filter((f) =>
    /\bjetonDossierValide\b/.test(readFileSync(f, "utf8")),
  );
  it("aucun fichier sous [id]/[jeton] ne l'importe", () => {
    expect(utilisateurs.filter((f) => f.includes(join("dossier", "[id]", "[jeton]")))).toEqual([]);
  });
  it("seuls jeton.ts, donnees.ts et journal-connexions.ts le mentionnent", () => {
    const noms = utilisateurs.map((f) => f.split("/").pop()).sort();
    expect(noms).toEqual(["donnees.ts", "jeton.ts", "journal-connexions.ts"]);
  });
});
