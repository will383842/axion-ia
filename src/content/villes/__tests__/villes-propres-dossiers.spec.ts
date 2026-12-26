import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Formule refusée (décision de Will) : on écrit « propres dossiers », « propres cas ». */
const FORMULE = /\bvrais\s+(dossiers|cas)\b/i;

function fichiers(dossier: string): string[] {
  return readdirSync(dossier, { withFileTypes: true }).flatMap((e) => {
    if (e.name === "__tests__") return [];
    const chemin = join(dossier, e.name);
    return e.isDirectory() ? fichiers(chemin) : [chemin];
  });
}

describe("textes des villes", () => {
  it("n'emploient jamais « vrais dossiers » ni « vrais cas »", () => {
    const tous = fichiers(join(process.cwd(), "src/content/villes"));
    expect(tous.length).toBeGreaterThan(50);
    expect(tous.filter((f) => FORMULE.test(readFileSync(f, "utf8")))).toEqual([]);
  });

  it("« chaque participant » repart avec ses dossiers : « leurs » désignerait les outils", () => {
    const texte = readFileSync(join(process.cwd(), "src/content/villes/copy/dunkerque.ts"), "utf8");
    expect(texte).not.toContain("sur leurs propres dossiers, sans aide");
  });
});

describe("messages français", () => {
  it("disent « vos propres cas », pas « vrais cas »", () => {
    const messages = readFileSync(join(process.cwd(), "src/messages/fr.json"), "utf8");
    expect(messages).not.toMatch(/vrais (?:cas|dossiers)(?![\p{L}])/iu);
  });
});
