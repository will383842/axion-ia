/**
 * Gardes de l'espace client, lues dans l'arbre syntaxique (un commentaire ne compte pas) :
 *   1. jamais le client de la session sans dire intra ou inter ;
 *   2. jamais la règle du payeur de la facturation inter ;
 *   3. un seul importateur de Prisma ;
 *   4. aucun champ de santé, d'évaluation ou de motif de sortie ;
 *   5. dans tout `src` : aucune conversion vers `PerimetreClient` hors du module de périmètre ;
 *   6. dans tout `src` : les pièces nominatives ne se lisent que par `clausesPiecesPour`.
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

const SRC = path.resolve(DOSSIER, "../../..");
const CHEMIN_PERIMETRE = path.relative(SRC, path.join(DOSSIER, MODULE_PERIMETRE));
const CHEMIN_PIECES = path.relative(SRC, path.join(DOSSIER, "pieces-visibles.ts"));
const PIECES_NOMINATIVES = "documentsNominatifsVisiblesPar";

/** Un périmètre fabriqué à la main, ou une lecture nominative qui contourne les rôles. */
function contournements(fichier: string, source: string): string[] {
  if (!source.includes("PerimetreClient") && !source.includes(PIECES_NOMINATIVES)) return [];
  const genre = fichier.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const arbre = ts.createSourceFile(fichier, source, ts.ScriptTarget.Latest, true, genre);
  const trouvees: string[] = [];
  const visiter = (noeud: ts.Node): void => {
    if (
      (ts.isAsExpression(noeud) || ts.isTypeAssertionExpression(noeud)) &&
      /\bPerimetreClient\b/.test(noeud.type.getText(arbre)) &&
      fichier !== CHEMIN_PERIMETRE
    ) {
      trouvees.push("périmètre fabriqué");
    }
    if (
      ts.isIdentifier(noeud) &&
      noeud.text === PIECES_NOMINATIVES &&
      ![CHEMIN_PERIMETRE, CHEMIN_PIECES].includes(fichier) &&
      !fichier.includes("__tests__")
    ) {
      trouvees.push("pièces nominatives lues hors de clausesPiecesPour");
    }
    ts.forEachChild(noeud, visiter);
  };
  visiter(arbre);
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

  it("aucun fichier de src ne contourne le module de périmètre", () => {
    const sources = readdirSync(SRC, { recursive: true, encoding: "utf8" }).filter((f) =>
      /\.tsx?$/.test(f),
    );
    expect(sources).toContain(CHEMIN_PERIMETRE);
    expect(sources).toContain(CHEMIN_PIECES);
    const enFaute = sources.flatMap((f) =>
      contournements(f, readFileSync(path.join(SRC, f), "utf8")).map((faute) => `${f} : ${faute}`),
    );
    expect(enFaute).toEqual([]);
  }, 60_000);

  it.each([
    ["const p = { fiches: [] } as unknown as PerimetreClient;", "périmètre fabriqué"],
    ["const p = x as PerimetreClient | null;", "périmètre fabriqué"],
    ["const p = <PerimetreClient>x;", "périmètre fabriqué"],
    ["const p = x as module.PerimetreClient;", "périmètre fabriqué"],
    [
      `const w = ${PIECES_NOMINATIVES}(p, types, inscriptions);`,
      "pièces nominatives lues hors de clausesPiecesPour",
    ],
  ])("mord hors du module sur : %s", (source, faute) => {
    expect(contournements("server/autre.ts", source)).toEqual([faute]);
  });

  it("l'unicité (session, stagiaire) dont dépendent les pièces nominatives est au schéma", () => {
    const schema = readFileSync(path.resolve(DOSSIER, "../../../../prisma/schema.prisma"), "utf8");
    const modele = /^model Enrollment \{[\s\S]*?^\}/m.exec(schema)?.[0] ?? "";
    expect(modele).toMatch(/@@unique\(\[sessionId, traineeId\]/);
  });
});
