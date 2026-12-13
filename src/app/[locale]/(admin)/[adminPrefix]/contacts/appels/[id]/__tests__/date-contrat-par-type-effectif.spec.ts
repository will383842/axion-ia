/**
 * La fiche d'un appel décide d'afficher « Contrat envoyé le » par le type EFFECTIF du
 * rendez-vous (colonne puis nom), comme l'agenda et la liste, et non par le seul nom.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const page = readFileSync(join(__dirname, "..", "page.tsx"), "utf8");

describe("fiche d'appel : date du contrat", () => {
  it("la lecture de la date est gardée par typeRdv === 'apporteur'", () => {
    const bloc = page.slice(
      page.indexOf("let contratEnvoyeLe"),
      page.indexOf("lireContratEnvoyeLeUn({"),
    );
    expect(bloc).toContain('typeRdv === "apporteur"');
    expect(bloc).not.toContain("estAppelApporteur");
  });
});
