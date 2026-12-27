/**
 * CLIQUET : un seul fichier change l'employeur d'une inscription ou le caractère inter-entreprises
 * d'une session EXISTANTE. Ailleurs, l'écriture échapperait aux refus de `reaffectation.ts`.
 *
 * Limite assumée : le test lit les arguments écrits dans l'appel (`update`, `updateMany`,
 * `upsert`) et le SQL brut ; un `data` préparé dans une variable lui échappe. La fusion et la
 * défusion de fiches, permises, n'écrivent ni l'un ni l'autre : les inscriptions restent sur la
 * fiche absorbée.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const SEUL = "src/server/actions/qualiopi/inter-entreprises.ts";

function fichiers(dossier: string): string[] {
  return readdirSync(join(RACINE, dossier), { withFileTypes: true }).flatMap((d) => {
    const chemin = `${dossier}/${d.name}`;
    if (d.isDirectory()) {
      return ["node_modules", "generated", "__tests__"].includes(d.name) ? [] : fichiers(chemin);
    }
    return /\.(ts|tsx|mjs|js)$/.test(d.name) && !/\.(spec|test)\./.test(d.name) ? [chemin] : [];
  });
}

/** Le texte entre la parenthèse ouvrante située en `debut` et sa fermante. */
function argumentsDe(source: string, debut: number): string {
  let profondeur = 0;
  for (let i = debut; i < source.length; i++) {
    if (source[i] === "(") profondeur++;
    if (source[i] === ")" && --profondeur === 0) return source.slice(debut, i);
  }
  return source.slice(debut);
}

const MODELES = [
  { appel: /\benrollment\s*\.\s*(update|updateMany|upsert)\s*\(/g, champ: "clientId" },
  {
    appel: /\btrainingSession\s*\.\s*(update|updateMany|upsert)\s*\(/g,
    champ: "interEntreprises",
  },
];
const SQL =
  /UPDATE\s+"?(enrollments"?[^;`]*\bclient_id|training_sessions"?[^;`]*\binter_entreprises)"?\s*=/i;

function fautes(source: string): number {
  // Les commentaires peuvent citer les champs, et porter des parenthèses isolées.
  const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "$1");
  let n = SQL.test(code) ? 1 : 0;
  for (const { appel, champ } of MODELES) {
    for (const m of code.matchAll(appel)) {
      const args = argumentsDe(code, m.index + m[0].length - 1);
      // Pour `where: { clientId }`, rien n'est écrit : on ne lit qu'à partir de `data`/`update`.
      const ecrit = args.slice(Math.max(0, args.search(/\b(data|update)\b/)));
      if (new RegExp(`\\b${champ}\\b\\s*(:(?!\\s*true\\b\\s*[,}]\\s*\\})|,|\\})`).test(ecrit)) n++;
    }
  }
  return n;
}

describe("un seul chemin réaffecte une place ou une session", () => {
  it("le détecteur voit les écritures, et elles seules", () => {
    expect(fautes("tx.enrollment.update({ where: { id }, data: { clientId: b } })")).toBe(1);
    expect(fautes("tx.enrollment.updateMany({ where: { id }, data: { clientId } })")).toBe(1);
    expect(fautes("p.trainingSession.update({ where: { id }, data: { interEntreprises } })")).toBe(
      1,
    );
    expect(fautes('q(`UPDATE "enrollments" SET client_id = ${b}`)')).toBe(1);
    expect(fautes("tx.enrollment.updateMany({ where: { clientId }, data: { statut } })")).toBe(0);
    expect(fautes("tx.enrollment.create({ data: { clientId } })")).toBe(0);
  });

  it("aucun autre fichier de src, scripts ou prisma", () => {
    const tous = ["src", "scripts", "prisma"].flatMap(fichiers);
    expect(tous).toContain(SEUL);
    const fautifs = tous.filter((f) => fautes(readFileSync(join(RACINE, f), "utf8")) > 0);
    expect(fautifs.map((f) => relative(".", f))).toEqual([SEUL]);
  });

  it("ce fichier passe par les deux refus partagés", () => {
    const code = readFileSync(join(RACINE, SEUL), "utf8");
    expect(code).toMatch(/await refusChangementEmployeur\(/);
    expect(code).toMatch(/await refusRetourIntra\(/);
  });
});
