/**
 * Gardes de l'espace client, lues dans l'arbre syntaxique (un commentaire ne compte pas) :
 *   1. jamais le client de la session sans dire intra ou inter ;
 *   2. jamais la règle du payeur de la facturation inter ;
 *   3. un seul importateur de Prisma ;
 *   4. aucun champ de santé, d'évaluation ou de motif de sortie.
 */

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import ts from "typescript";
import { describe, expect, it } from "vitest";

const DOSSIER = path.resolve(__dirname, "..");
const MODULE_PERIMETRE = "perimetre-espace-client.ts";
const REGLE_DU_PAYEUR = "resolveEnrollmentFinancement";
const CHAMPS_INTERDITS = [
  "decryptPii",
  "situationHandicap",
  "handicapDetailsChiffre",
  "adaptationsRealisees",
  "besoinAdaptationDeclareAt",
  "sortieMotif",
];

const nomDe = (n: ts.PropertyName): string =>
  ts.isIdentifier(n) || ts.isStringLiteral(n) ? n.text : "";

function fautes(fichier: string, source: string): string[] {
  const arbre = ts.createSourceFile(fichier, source, ts.ScriptTarget.Latest, true);
  const trouvees: string[] = [];

  const visiter = (noeud: ts.Node, sousSession: boolean): void => {
    let dansSession = sousSession;
    if (ts.isPropertyAssignment(noeud)) {
      const nom = nomDe(noeud.name);
      if (nom === "session") dansSession = true;
      if (nom === "select" || nom === "include") dansSession = false;
    }
    if (ts.isObjectLiteralExpression(noeud) && dansSession) {
      const cles = noeud.properties.map((p) => (p.name ? nomDe(p.name) : ""));
      if (cles.includes("clientId") && !cles.includes("interEntreprises")) {
        trouvees.push("client de session seul");
      }
    }
    if (
      ts.isPropertyAccessExpression(noeud) &&
      noeud.name.text === "clientId" &&
      ts.isPropertyAccessExpression(noeud.expression) &&
      noeud.expression.name.text === "session" &&
      fichier !== MODULE_PERIMETRE
    ) {
      trouvees.push("client de session lu hors du périmètre");
    }
    if (ts.isIdentifier(noeud) && noeud.text === REGLE_DU_PAYEUR) trouvees.push("règle du payeur");
    if (ts.isIdentifier(noeud) && CHAMPS_INTERDITS.includes(noeud.text)) {
      trouvees.push(`champ interdit ${noeud.text}`);
    }
    if (ts.isImportDeclaration(noeud) || ts.isExportDeclaration(noeud)) {
      const cible = noeud.moduleSpecifier?.getText(arbre) ?? "";
      if (/prisma/i.test(cible) && fichier !== MODULE_PERIMETRE) trouvees.push("import de Prisma");
      const tout = ts.isImportDeclaration(noeud)
        ? noeud.importClause?.namedBindings !== undefined &&
          ts.isNamespaceImport(noeud.importClause.namedBindings)
        : noeud.exportClause === undefined;
      if (tout && /financements/.test(cible)) trouvees.push("import global de la facturation");
    }
    if (ts.isCallExpression(noeud) && noeud.expression.kind === ts.SyntaxKind.ImportKeyword) {
      trouvees.push("import dynamique");
    }
    ts.forEachChild(noeud, (enfant) => visiter(enfant, dansSession));
  };
  visiter(arbre, false);
  return trouvees;
}

const fichiers = readdirSync(DOSSIER, { recursive: true, encoding: "utf8" }).filter(
  (f) => /\.tsx?$/.test(f) && !f.includes("__tests__"),
);

describe("gardes de l'espace client", () => {
  it("le dossier est bien lu", () => {
    expect(fichiers).toContain(MODULE_PERIMETRE);
  });

  it.each(fichiers)("%s", (f) => {
    expect(fautes(f, readFileSync(path.join(DOSSIER, f), "utf8"))).toEqual([]);
  });

  it.each([
    ["const w = { session: { clientId: x } };", "client de session seul"],
    ["const w = { session: { is: { clientId: { in: x } } } };", "client de session seul"],
    ["const w = { session: { OR: [{ clientId }] } };", "client de session seul"],
    ["const c = i.session.clientId;", "client de session lu hors du périmètre"],
    [`import { ${REGLE_DU_PAYEUR} as r } from "x";`, "règle du payeur"],
    [`import * as f from "@/server/qualiopi/financements/x";`, "import global de la facturation"],
    [`export * from "@/server/qualiopi/financements/x";`, "import global de la facturation"],
    [`import { prisma } from "@/lib/prisma";`, "import de Prisma"],
    [`const m = await import("@/lib/prisma");`, "import dynamique"],
    ["const s = { select: { sortieMotif: true } };", "champ interdit sortieMotif"],
  ])("mord sur : %s", (source, faute) => {
    expect(fautes("autre.ts", source)).toContain(faute);
  });

  it("laisse passer la forme juste", () => {
    const juste = "const w = { session: { interEntreprises: false, clientId } };";
    expect(fautes("autre.ts", juste)).toEqual([]);
  });

  it("l'unicité (session, stagiaire) dont dépendent les pièces nominatives est au schéma", () => {
    const schema = readFileSync(path.resolve(DOSSIER, "../../../../prisma/schema.prisma"), "utf8");
    const modele = /^model Enrollment \{[\s\S]*?^\}/m.exec(schema)?.[0] ?? "";
    expect(modele).toMatch(/@@unique\(\[sessionId, traineeId\]/);
  });
});
