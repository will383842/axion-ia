/**
 * Chaque envoi à un formateur porte `prenom` dans sa charge : sans lui, le
 * gabarit écrit « Bonjour, » même quand la fiche connaît le prénom.
 *
 * La fiche d'adaptation (`remises.ts`) n'est pas encore du nombre : elle écrit
 * « Bonjour, » tant que sa charge ne porte pas le champ.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const EMETTEURS: ReadonlyArray<readonly [string, string]> = [
  ["qualiopi/trainers/mission-formateur.ts", "      prenom: trainer.prenom,\n"],
  ["qualiopi/trainers/convocation-formateur.ts", "      prenom: sf.trainer.prenom,\n"],
  ["qualiopi/emargement/demande-contresignature.ts", "            prenom: trainer.prenom,\n"],
  ["actions/qualiopi/trainer-contrat.ts", ".trim(),\n      prenom: trainer.prenom,\n"],
  ["actions/formateur/auth.actions.ts", "      prenom: trainer.prenom || undefined,\n"],
  ["actions/coaching-admin/formateurs.actions.ts", "    prenom: trainer.prenom || undefined,\n"],
];

describe("charge des envois aux formateurs", () => {
  it.each(EMETTEURS)("%s passe le prénom", (fichier, ligne) => {
    const source = readFileSync(join(process.cwd(), "src", "server", fichier), "utf8");
    expect(source).toContain(ligne);
  });
});
