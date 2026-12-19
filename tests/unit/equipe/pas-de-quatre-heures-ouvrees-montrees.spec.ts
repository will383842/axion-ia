/**
 * @vitest-environment node
 */
// La fenêtre de 4 heures ouvrées est INTERNE (suivi côté serveur) : aucun texte de src/app/** ni de
// src/components/equipe/** ne la montre à un client ou à un collaborateur. Ce test refuse son retour.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINES = ["src/app", "src/components/equipe"];
const MOTIF = /quatre heures ouvr|\b4 ?h(?:eures?)? ouvr|\b240 ?min(?:utes)? ouvr/i;

function fichiers(dir: string): string[] {
  return readdirSync(dir).flatMap((nom) => {
    const p = join(dir, nom);
    if (statSync(p).isDirectory()) return nom === "__tests__" ? [] : fichiers(p);
    return /\.(tsx?|json)$/.test(nom) && !/\.(spec|test)\./.test(nom) ? [p] : [];
  });
}

describe("« 4 heures ouvrées » n'est jamais montré", () => {
  it("aucun fichier de l'interface ne le porte", () => {
    const fautifs = RACINES.flatMap(fichiers).filter((f) => MOTIF.test(readFileSync(f, "utf8")));
    expect(fautifs).toEqual([]);
  });
});
