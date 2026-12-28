/** Les fichiers reçus se lisent par la lecture contrôlée de `cv-storage`, nulle part ailleurs. */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = join(process.cwd(), "src");
const STOCKAGE = join("server", "careers", "cv-storage.ts");

const sources = (readdirSync(RACINE, { recursive: true }) as string[]).filter(
  (f) => /\.tsx?$/.test(f) && !/__tests__|\.(spec|test)\./.test(f),
);

/**
 * Lecture directe d'un fichier reçu : l'ancien nom `readCv`, ou une lecture du disque dans un
 * fichier qui cite un chemin de CV ou de photo. Mettre la colonne à `null` n'est pas la citer.
 */
function litDirectement(code: string): boolean {
  if (/\breadCv\b/.test(code)) return true;
  const citeUnChemin = /\b(cv|photo)StoragePath\b(?!: null,)/.test(code);
  return citeUnChemin && /\b(readFile|readFileSync|createReadStream)\b/.test(code);
}

describe("lecture des fichiers reçus", () => {
  it("aucune lecture directe hors du module de stockage", () => {
    expect(sources.length).toBeGreaterThan(1000);
    const fautifs = sources.filter(
      (f) => f !== STOCKAGE && litDirectement(readFileSync(join(RACINE, f), "utf8")),
    );
    expect(fautifs).toEqual([]);
  });

  it.each([
    ["ancien nom", "await readCv(chemin)", true],
    ["CV lu sur le disque", "const b = await readFile(a.cvStoragePath);", true],
    ["photo lue en flux", "createReadStream(avis.photoStoragePath)", true],
    ["lecture synchrone", "const p = a.photoStoragePath; readFileSync(p)", true],
    ["lecture contrôlée", "await lireCvVerifie(a.cvStoragePath, origine)", false],
    ["autre fichier du disque", "await readFile(gabarit)", false],
    ["colonne vidée", "await readFile(autre); const d = { photoStoragePath: null, }", false],
  ])("la garde reconnaît : %s", (_nom, code, attendu) => {
    expect(litDirectement(code)).toBe(attendu);
  });

  it("le module de stockage n'exporte pas la lecture directe", () => {
    const code = readFileSync(join(RACINE, STOCKAGE), "utf8");
    expect(code).toContain("export async function lireCvVerifie");
    expect(code).not.toMatch(/export (async )?function readCv/);
  });
});
