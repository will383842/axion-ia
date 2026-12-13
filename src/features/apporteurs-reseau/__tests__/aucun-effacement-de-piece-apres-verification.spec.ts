// Verrou (décision du 03/12/2026) : ni la conformité, ni le redépôt, ni le refus n'effacent
// le contenu d'une pièce d'apporteur. Seule la purge RGPD (durées validées) et le droit à
// l'effacement le font. Rouge sur l'ancien code (deleteMany + purgeeAt + purgerContenuPieces).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const lire = (f: string) => readFileSync(join(__dirname, "..", f), "utf8");

describe("aucun geste de vérification n'efface une pièce", () => {
  it("jugerPiece : pas de deleteMany sur le contenu, pas de purgeeAt", () => {
    const s = lire("verification.ts");
    const debut = s.indexOf("export async function jugerPiece");
    const fin = s.indexOf("export async function piecesARetransmettre");
    const corps = s.slice(debut, fin);
    expect(corps).not.toMatch(/pieceApporteurContenu/);
    expect(corps).not.toMatch(/purgeeAt:\s*maintenant/);
  });

  it("le refus n'appelle aucune purge et ne vide pas l'IBAN", () => {
    const s = lire("verification.ts");
    expect(s).not.toMatch(/purgerContenuPieces/);
    expect(s).not.toMatch(/iban:\s*null/);
  });

  it("le redépôt n'efface pas l'ancienne version", () => {
    const s = lire("donnees.ts");
    expect(s).not.toMatch(/purgerContenuPieces/);
    expect(s).not.toMatch(/pieceApporteurContenu\.deleteMany/);
  });

  it("le texte montré à l'apporteur ne promet plus l'effacement", () => {
    const s = lire("regles-dossier.ts");
    expect(s).not.toMatch(/Supprimée dès qu'elle est vérifiée/);
  });
});
