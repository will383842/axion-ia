/**
 * Lot 0-E2 — tableau de correspondance des écrans de l'espace apporteur. Chaque page, route et action
 * serveur de l'espace ACTUEL (tout `src/app/apporteur` hors `_v10`) a sa ligne dans
 * `harmonie-ecran-serveur.json` : quel écran du nouvel espace la porte, dans quel état, et, si elle
 * manque ou diffère, quel lot la reprend. Une surface ajoutée sans ligne fait rougir.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, posix } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

import tableau from "./harmonie-ecran-serveur.json";

const RACINE = "src/app/apporteur";
const ETATS = ["present", "faux", "absent", "non-verifie"];
/** Lignes manquantes ou fausses qu'aucun lot du plan ne porte encore. La liste ne fait que baisser. */
const SANS_LOT: readonly string[] = [];

function fichiers(dossier: string): string[] {
  return readdirSync(dossier).flatMap((nom) => {
    const chemin = posix.join(dossier, nom);
    if (statSync(chemin).isDirectory())
      return nom === "_v10" || nom === "__tests__" ? [] : fichiers(chemin);
    return /\.tsx?$/.test(nom) && !/\.(spec|test)\.tsx?$/.test(nom) ? [chemin] : [];
  });
}

/** Les surfaces d'un fichier : la page ou la route elle-même, ou chacune de ses actions serveur. */
function surfaces(chemin: string, source: string): string[] {
  const court = chemin.slice(RACINE.length + 1);
  const trouvees = /\/(page\.tsx|route\.tsx?)$/.test(chemin) ? [court] : [];
  const arbre = ts.createSourceFile(chemin, source, ts.ScriptTarget.Latest, true);
  const premiere = arbre.statements[0];
  const serveur =
    premiere !== undefined &&
    ts.isExpressionStatement(premiere) &&
    ts.isStringLiteral(premiere.expression) &&
    premiere.expression.text === "use server";
  if (!serveur) return trouvees;
  for (const s of arbre.statements) {
    const exporte =
      ts.canHaveModifiers(s) &&
      ts.getModifiers(s)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
    if (ts.isExportDeclaration(s) && !s.isTypeOnly && s.exportClause) {
      if (ts.isNamedExports(s.exportClause))
        trouvees.push(...s.exportClause.elements.map((e) => `${court}#${e.name.text}`));
    }
    if (!exporte) continue;
    if (ts.isFunctionDeclaration(s) && s.name) trouvees.push(`${court}#${s.name.text}`);
    if (ts.isVariableStatement(s))
      trouvees.push(
        ...s.declarationList.declarations.map((d) => `${court}#${d.name.getText(arbre)}`),
      );
  }
  return trouvees;
}

const reelles = fichiers(RACINE).flatMap((f) => surfaces(f, readFileSync(f, "utf8")));
const lignes = tableau.lignes;

describe("tableau de correspondance des écrans de l'espace apporteur", () => {
  it("toute page, route ou action de l'espace actuel a sa ligne, et aucune ligne n'est morte", () => {
    const notees = lignes.map((l) => l.surface);
    expect(reelles.filter((s) => !notees.includes(s))).toEqual([]);
    expect(notees.filter((s) => !reelles.includes(s))).toEqual([]);
    expect(new Set(notees).size).toBe(notees.length);
  });

  it("chaque ligne a un état connu et un écran du nouvel espace qui existe", () => {
    for (const l of lignes) {
      expect(ETATS, l.surface).toContain(l.etat);
      for (const e of l.ecranV10)
        expect(existsSync(join(RACINE, e)), `${l.surface} → ${e}`).toBe(true);
      if (l.etat === "present") expect(l.lot, l.surface).toBeNull();
    }
  });

  it("aucune ligne absente ou fausse sans lot, hors la liste fermée", () => {
    const orphelines = lignes
      .filter((l) => (l.etat === "absent" || l.etat === "faux") && l.lot === null)
      .map((l) => l.surface);
    expect(orphelines.sort()).toEqual([...SANS_LOT].sort());
  });

  it("voit une action ajoutée (le recensement n'est pas aveugle)", () => {
    const source = `"use server";\nexport async function nouvelleAction() {}\n`;
    expect(surfaces(`${RACINE}/x/actions.ts`, source)).toEqual(["x/actions.ts#nouvelleAction"]);
    expect(reelles.length).toBeGreaterThan(60);
  });
});
