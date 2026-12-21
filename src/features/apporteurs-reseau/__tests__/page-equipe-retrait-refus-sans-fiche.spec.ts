import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Verrou de lecture : un retrait demandé par la personne AVANT toute fiche (donc sans accord ni fiche à garder)
// devient un refus de page : sans lui, le filet quotidien créerait la page générique.
const source = readFileSync(join(__dirname, "..", "page-equipe-retrait.ts"), "utf8");

describe("page-equipe-retrait : retrait sans fiche", () => {
  it("enregistre un refus quand la personne retire sans fiche", () => {
    expect(source).toMatch(
      /!m && decision\.retirer && motif === "personne"[\s\S]*enregistrerRefus\(apporteurId/,
    );
  });
});
