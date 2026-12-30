/**
 * Lecture STATIQUE du code : où chiffre-t-on avec `PII_ENCRYPTION_KEY` ? Sert la garde
 * `__tests__/garde-colonnes-chiffrees.spec.ts`. Aucune base, aucune clé, aucune valeur.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";

/** Les fonctions de `src/lib/pii-crypto.ts` qui chiffrent. Les enveloppes sont découvertes (voir `enveloppes`). */
const PRIMITIVES = ["encryptPii", "encryptPiiObject", "chiffrerOctetsPii"];
const OPERATIONS = new Set([
  "create",
  "createMany",
  "createManyAndReturn",
  "update",
  "updateMany",
  "upsert",
]);

export interface Appel {
  fichier: string;
  ligne: number;
  fonction: string;
  /** Noms des propriétés d'objet traversées, de l'écriture Prisma jusqu'à l'appel. */
  chemin: string[];
  /** Délégué Prisma, quand l'écriture est visible dans la même expression. */
  modele?: string;
}

export function sources(racine: string, dossiers: readonly string[]): Map<string, ts.SourceFile> {
  const resultat = new Map<string, ts.SourceFile>();
  const parcourir = (dossier: string): void => {
    for (const e of readdirSync(dossier, { withFileTypes: true })) {
      const chemin = join(dossier, e.name);
      if (e.isDirectory()) {
        if (!["node_modules", "__tests__", "generated"].includes(e.name)) parcourir(chemin);
        continue;
      }
      if (!/\.(ts|tsx|mjs)$/.test(e.name) || /\.(spec|test)\./.test(e.name)) continue;
      const nom = relative(racine, chemin).replaceAll("\\", "/");
      resultat.set(
        nom,
        ts.createSourceFile(nom, readFileSync(chemin, "utf8"), ts.ScriptTarget.Latest, true),
      );
    }
  };
  for (const d of dossiers) parcourir(join(racine, d));
  return resultat;
}

function nomAppele(n: ts.CallExpression): string | undefined {
  if (ts.isIdentifier(n.expression)) return n.expression.text;
  if (ts.isPropertyAccessExpression(n.expression)) return n.expression.name.text;
  return undefined;
}

function visiter(n: ts.Node, f: (n: ts.Node) => void): void {
  f(n);
  n.forEachChild((c) => visiter(c, f));
}

/** L'expression rend-elle le résultat d'un appel chiffrant ? (retour direct, ternaire, `??`, objet exclu) */
function rendUnChiffre(e: ts.Expression, noms: Set<string>): boolean {
  if (ts.isCallExpression(e)) return noms.has(nomAppele(e) ?? "");
  if (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isNonNullExpression(e))
    return rendUnChiffre(e.expression, noms);
  if (ts.isConditionalExpression(e))
    return rendUnChiffre(e.whenTrue, noms) || rendUnChiffre(e.whenFalse, noms);
  if (ts.isBinaryExpression(e)) return rendUnChiffre(e.left, noms) || rendUnChiffre(e.right, noms);
  return false;
}

/** Fonctions (et alias `const x = encryptPii`) qui rendent un chiffré : point fixe sur tout le dépôt. */
export function enveloppes(fichiers: Map<string, ts.SourceFile>): Set<string> {
  const noms = new Set(PRIMITIVES);
  for (let avant = 0; avant !== noms.size;) {
    avant = noms.size;
    for (const sf of fichiers.values()) {
      visiter(sf, (n) => {
        if (ts.isImportSpecifier(n) && n.propertyName && noms.has(n.propertyName.getText()))
          noms.add(n.name.text);
        if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer) {
          const i = n.initializer;
          if (ts.isIdentifier(i) && noms.has(i.text)) noms.add(n.name.text);
          if (ts.isArrowFunction(i) && !ts.isBlock(i.body) && rendUnChiffre(i.body, noms))
            noms.add(n.name.text);
        }
        if (ts.isReturnStatement(n) && n.expression) {
          let p: ts.Node = n.parent;
          while (p && !ts.isFunctionLike(p)) p = p.parent;
          if (!p) return;
          const nom =
            ts.isFunctionDeclaration(p) && p.name
              ? p.name.text
              : ts.isVariableDeclaration(p.parent) && ts.isIdentifier(p.parent.name)
                ? p.parent.name.text
                : undefined;
          if (!nom) return;
          let rendu: ts.Expression = n.expression;
          // `const x = encryptPii(…); return x;`
          if (ts.isIdentifier(rendu)) {
            const cible = rendu.text;
            visiter(p, (m) => {
              if (
                ts.isVariableDeclaration(m) &&
                ts.isIdentifier(m.name) &&
                m.name.text === cible &&
                m.initializer
              )
                rendu = m.initializer;
            });
          }
          if (rendUnChiffre(rendu, noms)) noms.add(nom);
        }
      });
    }
  }
  return noms;
}

function contexte(n: ts.Node): { chemin: string[]; modele?: string } {
  const chemin: string[] = [];
  for (let p: ts.Node = n; p.parent; p = p.parent) {
    const parent = p.parent;
    if (ts.isPropertyAssignment(parent) && parent.initializer === p)
      chemin.unshift(parent.name.getText().replaceAll('"', ""));
    else if (
      chemin.length === 0 &&
      ts.isBinaryExpression(parent) &&
      parent.right === p &&
      ts.isPropertyAccessExpression(parent.left)
    )
      chemin.unshift(parent.left.name.text);
    if (ts.isCallExpression(parent) && ts.isPropertyAccessExpression(parent.expression)) {
      const { name, expression } = parent.expression;
      if (OPERATIONS.has(name.text) && ts.isPropertyAccessExpression(expression))
        return { chemin, modele: expression.name.text };
    }
  }
  return { chemin };
}

export function appelsChiffrants(fichiers: Map<string, ts.SourceFile>): Appel[] {
  const noms = enveloppes(fichiers);
  const resultat: Appel[] = [];
  for (const [fichier, sf] of fichiers) {
    if (fichier === "src/lib/pii-crypto.ts") continue;
    visiter(sf, (n) => {
      if (!ts.isCallExpression(n)) return;
      const fonction = nomAppele(n);
      if (!fonction || !noms.has(fonction)) return;
      const ligne = sf.getLineAndCharacterOfPosition(n.getStart()).line + 1;
      resultat.push({ fichier, ligne, fonction, ...contexte(n) });
    });
  }
  return resultat;
}
