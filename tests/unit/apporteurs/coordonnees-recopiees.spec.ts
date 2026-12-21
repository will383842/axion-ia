/**
 * Les coordonnées recopiées à l'acceptation d'une offre (`garde-clic.ts`) ne sont pas couvertes par le masque de la
 * reprise. Un fichier de l'espace du collaborateur qui lit ces champs doit donc passer par `coordonneesMasquees`.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = join(process.cwd(), "src/app/apporteur");
const CHAMPS = "personneNom|personneEmail|personneEmailHash|personneTelephone";
// Lecture d'un champ de la base : `x.champ`, `x?.champ` ou `champ: true` (select).
const LECTURE = new RegExp(`(?:\\.|\\?\\.)(?:${CHAMPS})\\b|\\b(?:${CHAMPS})\\s*:\\s*true`);
const BASE = /@\/lib\/prisma|presentationEntreprise|\btx\./;

function fichiers(dir: string): string[] {
  return readdirSync(dir).flatMap((nom) => {
    const chemin = join(dir, nom);
    if (statSync(chemin).isDirectory()) return fichiers(chemin);
    return /\.(ts|tsx)$/.test(nom) && !/\.spec\.|__tests__/.test(chemin) ? [chemin] : [];
  });
}

export function fautif(source: string): boolean {
  return LECTURE.test(source) && BASE.test(source) && !source.includes("coordonneesMasquees");
}

describe("espace du collaborateur : champs de contact recopiés", () => {
  it("aucun fichier ne les lit sans passer par coordonneesMasquees", () => {
    const fautifs = fichiers(RACINE).filter((f) => fautif(readFileSync(f, "utf8")));
    expect(fautifs).toEqual([]);
  });

  it("la garde reconnaît une lecture sans masque", () => {
    expect(fautif('import { prisma } from "@/lib/prisma"; const x = p.personneEmail;')).toBe(true);
    expect(fautif("select: { personneTelephone: true }; tx.x")).toBe(true);
    expect(
      fautif('import { coordonneesMasquees } from "x"; tx.y; const x = p.personneEmail;'),
    ).toBe(false);
  });
});
