/**
 * Gardes de structure des suites d'un examen d'appel (lues dans les sources, sans base).
 * Les comportements sont vérifiés sur Postgres réel : tests/integration/apporteurs/suites-examen-appel.spec.ts.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const lire = (chemin: string) => readFileSync(join(process.cwd(), chemin), "utf8");
const PASSAGE = lire("src/features/apporteurs-reseau/passage-quotidien.ts");

describe("passage quotidien : les suites d'un appel non retenu", () => {
  it("l'étape est rejouée AVANT l'autofacturation", () => {
    const rejeu = PASSAGE.indexOf('["autofacturation", () => etapeAutofacturation');
    const etape = PASSAGE.indexOf('"appels-non-retenus",\n');
    expect(etape).toBeGreaterThan(-1);
    expect(rejeu).toBeGreaterThan(-1);
    expect(etape).toBeLessThan(rejeu);
  });

  it("l'étape reste dans le passage quotidien seul (pas dans le job horaire)", () => {
    const bloc = PASSAGE.slice(
      PASSAGE.indexOf("const ETAPES_FACTURATION"),
      PASSAGE.indexOf("function bilanVide"),
    );
    expect(bloc).not.toContain("appels-non-retenus");
  });

  it("aucune commission ne naît hors du verrou : pas d'écriture directe sur le client Prisma", () => {
    const etape = PASSAGE.slice(
      PASSAGE.indexOf("async function etapeCommissions"),
      PASSAGE.indexOf("async function etapeVigilance"),
    );
    expect(etape).not.toMatch(/await ecrire\(prisma\)/);
    expect(etape).not.toMatch(/prisma\.commissionApporteur\.create/);
    // Chemin direct + deux écritures de la part du parrain.
    expect(etape.match(/ecrireSousVerrouDeLAppel\(/g)?.length).toBeGreaterThanOrEqual(3);
  });

  it("le verrou des demandes suit le verrou du SIREN, puis l'état est relu avant d'écrire", () => {
    const debut = PASSAGE.indexOf("export async function ecrireSousVerrouDeLAppel");
    const aide = PASSAGE.slice(debut, debut + 2500);
    const siren = aide.indexOf("pg_advisory_xact_lock");
    const demandes = aide.indexOf("verrouillerDemandes(");
    const releve = aide.indexOf("etatExamenDansTransaction(");
    expect(siren).toBeGreaterThan(-1);
    expect(demandes).toBeGreaterThan(siren);
    expect(releve).toBeGreaterThan(demandes);
  });
});

describe("suites : interdits tenus", () => {
  const SOURCES = [
    "src/features/apporteurs-reseau/appel-non-retenu.ts",
    "src/server/equipe/demandes/examen-appel.ts",
  ].map(lire);
  it("ni litigeDepuis, ni statut « retenue » temporaire, ni constaterManquement, ni suppression", () => {
    for (const source of SOURCES) {
      const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
      expect(code).not.toMatch(/litigeDepuis/);
      expect(code).not.toMatch(/constaterManquement/);
      expect(code).not.toMatch(/\.delete\(|\.deleteMany\(|DELETE FROM/);
      expect(code).not.toMatch(/statut:\s*"retenue"/);
    }
  });
});
