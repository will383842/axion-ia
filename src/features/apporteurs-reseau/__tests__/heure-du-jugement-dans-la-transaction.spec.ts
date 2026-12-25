/**
 * @vitest-environment node
 *
 * `creerPresentation` : l'heure à laquelle on juge les demandes d'appel ouvertes est prise DANS la transaction relancée
 * (après le verrou), jamais avant : un rejeu après conflit de sérialisation juge à l'heure du rejeu.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const src = readFileSync(join(__dirname, "..", "presentations.ts"), "utf8");
const debut = src.indexOf("export async function creerPresentation");
const corps = src.slice(debut, src.indexOf("// ── Lecture pour la console", debut));
const iTx = corps.indexOf("prisma.$transaction(async (tx) => {");
const iVerrou = corps.indexOf("pg_advisory_xact_lock");
const iJuge = corps.indexOf("const jugeAt = maintenantImpose ?? new Date();");

describe("heure du jugement des demandes d'appel", () => {
  it("est prise dans la transaction, après le verrou", () => {
    expect(iTx).toBeGreaterThan(0);
    expect(iVerrou).toBeGreaterThan(iTx);
    expect(iJuge).toBeGreaterThan(iVerrou);
  });
  it("sert à lire les demandes ouvertes, à juger la réservation et la file d'attente", () => {
    const tx = corps.slice(iJuge);
    expect(tx).toMatch(/lireDemandesAppelOuvertes\(tx, \{[^}]*maintenant: jugeAt/s);
    expect(tx).toMatch(/perimetreOccupeParPresentation\([^)]*jugeAt/s);
    expect(tx).toMatch(/fenetreOuverteParUnAutre\([^)]*jugeAt/s);
  });
});
