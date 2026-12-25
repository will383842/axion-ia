/**
 * Qui lit quel nom ? Suit les appels depuis une entrée (site ou worker), déclaration par déclaration.
 *
 * Suivre les fichiers ne suffit pas : un fichier importé pour une seule de ses fonctions compterait en
 * entier. Ici, une déclaration n'est atteinte que si une déclaration atteinte (ou le code exécuté au
 * chargement d'un module importé) la nomme. Imports statiques, dynamiques et ré-exports compris.
 *
 * Statique, sans typage : au doute, la déclaration compte comme atteinte. Une lecture par un nom
 * d'interrupteur CALCULÉ lui échappe.
 */
import { readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import ts from "typescript";

/** `*` = tout le module. */
type Cible = { readonly spec: string; readonly nom: string };

interface Declaration {
  readonly refs: Set<string>;
  /** Accès par espace de noms (`import * as X` puis `X.f`) : « X.f ». */
  readonly membres: Set<string>;
  readonly dynamiques: Cible[];
  readonly lus: Set<string>;
}

interface Module {
  readonly locales: Map<string, Declaration>;
  readonly imports: Map<string, Cible>;
  /** Nom exporté → déclaration locale, ou ré-export d'un autre module. */
  readonly exports: Map<string, string | Cible>;
  readonly etoiles: string[];
  readonly charges: string[];
  /** Exécuté au chargement du module. */
  readonly corps: Declaration;
}

const vide = (): Declaration => ({
  refs: new Set(),
  membres: new Set(),
  dynamiques: [],
  lus: new Set(),
});

function nomsLies(n: ts.BindingName): string[] {
  if (ts.isIdentifier(n)) return [n.text];
  return n.elements.flatMap((e) => (ts.isOmittedExpression(e) ? [] : nomsLies(e.name)));
}

/** `const { a, b } = await import("x")` et `(await import("x")).a` : seulement ces noms ; sinon, tout. */
function nomsDemandes(appel: ts.Node): string[] {
  let n = appel.parent;
  while (ts.isAwaitExpression(n) || ts.isParenthesizedExpression(n)) n = n.parent;
  if (ts.isPropertyAccessExpression(n) && !["then", "catch", "finally"].includes(n.name.text)) {
    return [n.name.text];
  }
  if (ts.isVariableDeclaration(n) && ts.isObjectBindingPattern(n.name)) {
    const els = n.name.elements;
    if (els.every((e) => !e.dotDotDotToken)) {
      return els.map((e) => (e.propertyName ?? e.name).getText());
    }
  }
  return ["*"];
}

function relever(racine: ts.Node, d: Declaration, cherches: ReadonlySet<string>): void {
  const voir = (n: ts.Node): void => {
    if (ts.isTypeNode(n) || ts.isInterfaceDeclaration(n) || ts.isTypeAliasDeclaration(n)) return;
    if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const a = n.arguments[0];
      if (a && ts.isStringLiteralLike(a)) {
        for (const nom of nomsDemandes(n)) d.dynamiques.push({ spec: a.text, nom });
      }
    }
    if (ts.isStringLiteralLike(n) && cherches.has(n.text)) d.lus.add(n.text);
    if (ts.isIdentifier(n)) {
      if (cherches.has(n.text)) d.lus.add(n.text);
      const p = n.parent;
      const simpleNom =
        (ts.isPropertyAccessExpression(p) && p.name === n) ||
        (ts.isPropertyAssignment(p) && p.name === n) ||
        (ts.isJsxAttribute(p) && p.name === n);
      if (!simpleNom) d.refs.add(n.text);
      if (ts.isPropertyAccessExpression(p) && p.expression === n) {
        d.membres.add(`${n.text}.${p.name.text}`);
      } else if (!simpleNom) d.membres.add(`${n.text}.*`);
    }
    ts.forEachChild(n, voir);
  };
  voir(racine);
}

function analyser(fichier: string, contenu: string, cherches: ReadonlySet<string>): Module {
  const sf = ts.createSourceFile(
    fichier,
    contenu,
    ts.ScriptTarget.ES2022,
    true,
    fichier.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const m: Module = {
    locales: new Map(),
    imports: new Map(),
    exports: new Map(),
    etoiles: [],
    charges: [],
    corps: vide(),
  };
  const poser = (noms: string[], n: ts.Node, exporte: boolean, defaut = false) => {
    const d = vide();
    relever(n, d, cherches);
    for (const nom of noms) {
      const deja = m.locales.get(nom); // surcharges d'une même fonction
      if (deja) relever(n, deja, cherches);
      else m.locales.set(nom, d);
      if (exporte) m.exports.set(defaut ? "default" : nom, nom);
    }
  };
  for (const s of sf.statements) {
    const mods = ts.canHaveModifiers(s) ? (ts.getModifiers(s) ?? []) : [];
    const exporte = mods.some((x) => x.kind === ts.SyntaxKind.ExportKeyword);
    const defaut = mods.some((x) => x.kind === ts.SyntaxKind.DefaultKeyword);
    if (ts.isImportDeclaration(s) && ts.isStringLiteral(s.moduleSpecifier)) {
      const spec = s.moduleSpecifier.text;
      const c = s.importClause;
      if (c?.isTypeOnly) continue;
      const nommes = c?.namedBindings;
      // `import { type A }` seul : effacé à la compilation, le module n'est pas chargé.
      const queDesTypes =
        c !== undefined &&
        c.name === undefined &&
        nommes !== undefined &&
        ts.isNamedImports(nommes) &&
        nommes.elements.length > 0 &&
        nommes.elements.every((e) => e.isTypeOnly);
      if (queDesTypes) continue;
      m.charges.push(spec);
      if (c?.name) m.imports.set(c.name.text, { spec, nom: "default" });
      if (nommes && ts.isNamespaceImport(nommes)) {
        m.imports.set(nommes.name.text, { spec, nom: "*" });
      } else if (nommes) {
        for (const e of nommes.elements) {
          if (!e.isTypeOnly) {
            m.imports.set(e.name.text, { spec, nom: (e.propertyName ?? e.name).text });
          }
        }
      }
    } else if (ts.isExportDeclaration(s)) {
      if (s.isTypeOnly) continue;
      const spec =
        s.moduleSpecifier && ts.isStringLiteral(s.moduleSpecifier) ? s.moduleSpecifier.text : null;
      if (spec !== null) m.charges.push(spec);
      if (!s.exportClause) {
        if (spec !== null) m.etoiles.push(spec);
      } else if (ts.isNamedExports(s.exportClause)) {
        for (const e of s.exportClause.elements) {
          const source = (e.propertyName ?? e.name).text;
          m.exports.set(e.name.text, spec === null ? source : { spec, nom: source });
        }
      } else if (spec !== null) m.exports.set(s.exportClause.name.text, { spec, nom: "*" });
    } else if (ts.isFunctionDeclaration(s) || ts.isClassDeclaration(s)) {
      poser([s.name?.text ?? "default"], s, exporte, defaut);
    } else if (ts.isVariableStatement(s)) {
      for (const v of s.declarationList.declarations) poser(nomsLies(v.name), v, exporte);
    } else if (ts.isExportAssignment(s)) {
      poser(["default"], s.expression, true);
    } else if (ts.isEnumDeclaration(s)) {
      poser([s.name.text], s, exporte);
    } else relever(s, m.corps, cherches);
  }
  return m;
}

export interface Analyse {
  /** Noms lus depuis ces entrées → chemin d'appel, de l'entrée au lecteur (pour lire un rouge). */
  lecteurs: (entrees: ReadonlyArray<string>) => Map<string, string>;
}

/**
 * `ignores` : fichiers qui citent les noms sans les lire (le registre lui-même).
 * `sources` remplace ou ajoute un fichier (chemin relatif → contenu) : pour les essais et les sabotages.
 */
export function analyse(
  racine: string,
  cherches: ReadonlySet<string>,
  ignores: ReadonlyArray<string> = [],
  sources: Readonly<Record<string, string>> = {},
): Analyse {
  const modules = new Map<string, Module>();
  const chemins = new Map<string, string | null>();
  const remplaces = new Map(Object.entries(sources).map(([f, c]) => [join(racine, f), c]));
  const horsJeu = new Set(ignores.map((f) => join(racine, f)));
  const moduleDe = (f: string): Module => {
    let m = modules.get(f);
    if (!m)
      modules.set(f, (m = analyser(f, remplaces.get(f) ?? readFileSync(f, "utf8"), cherches)));
    return m;
  };
  const estFichier = (f: string) =>
    remplaces.has(f) || statSync(f, { throwIfNoEntry: false })?.isFile() === true;
  const resoudre = (spec: string, depuis: string): string | null => {
    if (!spec.startsWith("@/") && !spec.startsWith(".")) return null;
    const base = spec.startsWith("@/")
      ? join(racine, "src", spec.slice(2))
      : resolve(dirname(depuis), spec);
    let r = chemins.get(base);
    if (r === undefined) {
      const sansJs = base.replace(/\.js$/, "");
      r =
        [base, `${sansJs}.ts`, `${sansJs}.tsx`, join(base, "index.ts"), join(base, "index.tsx")]
          .filter((c) => /\.tsx?$/.test(c))
          .find(estFichier) ?? null;
      chemins.set(base, r);
    }
    return r;
  };

  return {
    lecteurs(entrees) {
      const lus = new Map<string, string>();
      const vus = new Set<string>();
      const charges = new Set<string>();
      const pile: { readonly ici: string; readonly faire: () => void }[] = [];
      const parents = new Map<string, string>();
      let ici = "";
      const plusTard = (cle: string, faire: () => void) => {
        parents.set(cle, ici);
        pile.push({ ici: cle, faire });
      };
      const chemin = (): string => {
        const pas: string[] = [];
        for (let c = ici; c !== ""; c = parents.get(c) ?? "") {
          const f = c.slice(racine.length + 1).replace(/[#@].*$/, "");
          if (pas[0] !== f) pas.unshift(f);
        }
        return pas.join(" > ");
      };

      const suivre = (d: Declaration, f: string, m: Module) => {
        if (!horsJeu.has(f)) {
          for (const n of d.lus) if (!lus.has(n)) lus.set(n, chemin());
        }
        for (const r of d.refs) {
          if (m.locales.has(r)) locale(f, r);
          const i = m.imports.get(r);
          if (!i) continue;
          if (i.nom !== "*") exporte(i.spec, i.nom, f);
          else if (d.membres.has(`${r}.*`)) exporte(i.spec, "*", f);
          else {
            for (const x of d.membres) {
              if (x.startsWith(`${r}.`)) exporte(i.spec, x.slice(r.length + 1), f);
            }
          }
        }
        for (const c of d.dynamiques) exporte(c.spec, c.nom, f);
      };
      const locale = (f: string, nom: string) => {
        const cle = `${f}#${nom}`;
        if (vus.has(cle)) return;
        vus.add(cle);
        plusTard(cle, () => {
          const m = moduleDe(f);
          const d = m.locales.get(nom);
          if (d) suivre(d, f, m);
          else {
            const i = m.imports.get(nom);
            if (i) exporte(i.spec, i.nom, f);
          }
        });
      };
      const charger = (f: string) => {
        if (charges.has(f)) return;
        charges.add(f);
        plusTard(`${f}#`, () => {
          const m = moduleDe(f);
          suivre(m.corps, f, m);
          for (const s of m.charges) {
            const c = resoudre(s, f);
            if (c) charger(c);
          }
        });
      };
      const exporte = (spec: string, nom: string, depuis: string) => {
        const f = resoudre(spec, depuis);
        if (f) depuisModule(f, nom);
      };
      const depuisModule = (f: string, nom: string) => {
        const cle = `${f}@${nom}`;
        if (vus.has(cle)) return;
        vus.add(cle);
        charger(f);
        plusTard(cle, () => {
          const m = moduleDe(f);
          const e = m.exports.get(nom);
          if (nom === "*") for (const n of m.exports.keys()) depuisModule(f, n);
          else if (typeof e === "string") locale(f, e);
          else if (e) exporte(e.spec, e.nom, f);
          if (nom === "*" || e === undefined) for (const s of m.etoiles) exporte(s, nom, f);
        });
      };

      for (const e of entrees) {
        const f = join(racine, e);
        charger(f);
        for (const n of moduleDe(f).locales.keys()) locale(f, n);
        depuisModule(f, "*");
      }
      for (let t = pile.pop(); t; t = pile.pop()) {
        ici = t.ici;
        t.faire();
      }
      return lus;
    },
  };
}
