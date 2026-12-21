import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { FORMULES_REFUSEES } from "../../brand/formules-refusees";

/**
 * Décision de Will (17/12) : la KB et les prompts du générateur abandonnent l'angle
 * « temps perdu en tâches administratives » et le trio « devis, relances, comptes rendus ». Ces expressions ne
 * doivent réapparaître ni dans les seeds, ni dans les prompts, ni dans la KB.
 * Seuls les fichiers qui LES INTERDISENT les citent (liste de refus, guide de conviction).
 */
const RACINE = join(__dirname, "../../../../..");
const DOSSIERS = ["src/server/content-gen", "prisma/seeds/content-gen"];
const AUTORISES = [
  "src/server/content-gen/brand/formules-refusees.ts",
  "src/server/content-gen/brand/guide-conviction.ts",
];
const MOTIFS: RegExp[] = [
  /temps\s+perdu\s+en\s+t[âa]ches\s+administratives/i,
  /devis,\s*relances(,|\s+et)\s+(comptes\s+rendus|reporting)/i,
  /relances\s+et\s+comptes\s+rendus/i,
];

function fichiers(dir: string): string[] {
  return readdirSync(dir).flatMap((nom) => {
    const p = join(dir, nom);
    if (statSync(p).isDirectory()) return nom === "__tests__" ? [] : fichiers(p);
    return /\.ts$/.test(nom) && !/\.(spec|test)\.ts$/.test(nom) ? [p] : [];
  });
}

describe("angles abandonnés du générateur", () => {
  it("n'apparaissent ni dans la KB, ni dans les seeds, ni dans les prompts", () => {
    const fautes: string[] = [];
    for (const d of DOSSIERS) {
      for (const f of fichiers(join(RACINE, d))) {
        const rel = relative(RACINE, f).replace(/\\/g, "/");
        if (AUTORISES.includes(rel)) continue;
        const texte = readFileSync(f, "utf8").replace(/[’`]/g, "'");
        for (const m of MOTIFS) if (m.test(texte)) fautes.push(`${rel} : ${m}`);
      }
    }
    expect(fautes).toEqual([]);
  });

  it("restent dans la liste des formules refusées", () => {
    const liste = FORMULES_REFUSEES.map((f) => f.formule);
    for (const x of [
      "temps perdu en tâches administratives",
      "devis, relances, comptes rendus",
      "devis, relances et reporting",
    ])
      expect(liste).toContain(x);
  });
});
