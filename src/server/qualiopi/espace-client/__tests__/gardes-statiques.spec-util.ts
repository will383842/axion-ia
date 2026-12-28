/**
 * Lecture de l'arbre syntaxique pour les gardes de l'espace client. Un nom se suit à travers les alias
 * du fichier : import renommé, constante, déstructuration, accès entre crochets, clé calculée, alias de
 * type. Ce qui ne se lit pas (valeur venue d'ailleurs) est une faute, pas un laissez-passer.
 *
 * Angle mort : une valeur passée en paramètre à une fonction change de nom sans être suivie.
 */

import path from "node:path";

import ts from "typescript";

export const MODULE_PERIMETRE = "perimetre-espace-client.ts";
export const MODULE_PIECES = "pieces-visibles.ts";
export const REGLE_DU_PAYEUR = "resolveEnrollmentFinancement";
export const PIECES_NOMINATIVES = "documentsNominatifsVisiblesPar";
const PORTE_DES_PIECES = "clausesPiecesPour";
const TYPE_PERIMETRE = "PerimetreClient";

const NOMS_INTERDITS: ReadonlyMap<string, string> = new Map([
  [REGLE_DU_PAYEUR, "règle du payeur"],
  ...[
    "decryptPii",
    "situationHandicap",
    "handicapDetailsChiffre",
    "adaptationsRealisees",
    "besoinAdaptationDeclareAt",
    "sortieMotif",
  ].map((c): [string, string] => [c, `champ interdit ${c}`]),
]);

/** Le filtre « hors séances d'essai » du socle : il ne parle ni de client ni d'entreprise. */
const MODULE_ESSAI = "@/server/qualiopi/essai/perimetre";
const FILTRE_HORS_ESSAI = "HORS_ESSAI";

/** Les seuls modules extérieurs au dossier, par fichier. Un ajout se justifie en relecture. */
const IMPORTS_EXTERIEURS: Readonly<Record<string, readonly string[]>> = {
  [MODULE_PERIMETRE]: [
    // Le TYPE seul : la liste des types de projet, pour qu'un type ajouté doive être classé.
    "@/features/dossier-client/prestations",
    // Le filtre « hors séances d'essai », dont le littéral n'a qu'une source.
    MODULE_ESSAI,
    // Le jour de Paris, pour la borne de l'information des stagiaires : pur.
    "@/lib/calendar-grid",
    "@/server/qualiopi/financements/inter-entreprises",
    "../../../../prisma/generated/client",
  ],
  "vue-prestations.ts": ["@/features/dossier-client/prestations"],
};

/** Retire parenthèses, `!`, `as`, `satisfies`, `<T>` et `await` autour d'une expression. */
function nu(e: ts.Expression): ts.Expression {
  let x = e;
  while (
    ts.isParenthesizedExpression(x) ||
    ts.isNonNullExpression(x) ||
    ts.isAsExpression(x) ||
    ts.isSatisfiesExpression(x) ||
    ts.isTypeAssertionExpression(x) ||
    ts.isAwaitExpression(x)
  ) {
    x = x.expression;
  }
  return x;
}

function parcourir(racine: ts.Node, voir: (n: ts.Node) => void): void {
  voir(racine);
  ts.forEachChild(racine, (e) => parcourir(e, voir));
}

/** Les valeurs des variables du fichier, par nom, toutes portées confondues. */
type Valeurs = ReadonlyMap<string, readonly ts.Expression[]>;

function valeursDe(arbre: ts.SourceFile): Valeurs {
  const valeurs = new Map<string, ts.Expression[]>();
  parcourir(arbre, (n) => {
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer) {
      valeurs.set(n.name.text, [...(valeurs.get(n.name.text) ?? []), n.initializer]);
    }
  });
  return valeurs;
}

/** Le texte d'une expression constante (littéral, concaténation, gabarit, constante), ou `null`. */
function texteDe(e: ts.Expression, valeurs: Valeurs, vus: readonly string[] = []): string | null {
  const x = nu(e);
  if (ts.isStringLiteralLike(x)) return x.text;
  if (ts.isBinaryExpression(x) && x.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const [a, b] = [texteDe(x.left, valeurs, vus), texteDe(x.right, valeurs, vus)];
    return a === null || b === null ? null : a + b;
  }
  if (ts.isTemplateExpression(x)) {
    let texte = x.head.text;
    for (const s of x.templateSpans) {
      const t = texteDe(s.expression, valeurs, vus);
      if (t === null) return null;
      texte += t + s.literal.text;
    }
    return texte;
  }
  if (ts.isIdentifier(x) && !vus.includes(x.text)) {
    const [seule, ...autres] = valeurs.get(x.text) ?? [];
    if (seule && autres.length === 0) return texteDe(seule, valeurs, [...vus, x.text]);
  }
  return null;
}

/** Le nom d'une clé, `null` si elle est calculée et illisible. */
function nomDe(n: ts.PropertyName, valeurs: Valeurs): string | null {
  if (ts.isComputedPropertyName(n)) return texteDe(n.expression, valeurs);
  return n.text;
}

/** `a.b` ou `a["b"]` : l'objet et le nom lu. */
function acces(
  e: ts.Node,
  valeurs: Valeurs,
): { objet: ts.Expression; nom: string | null } | undefined {
  if (ts.isPropertyAccessExpression(e)) return { objet: e.expression, nom: e.name.text };
  if (ts.isElementAccessExpression(e)) {
    return { objet: e.expression, nom: texteDe(e.argumentExpression, valeurs) };
  }
  return undefined;
}

const nomLie = (b: ts.BindingElement, valeurs: Valeurs): string | null =>
  b.propertyName ? nomDe(b.propertyName, valeurs) : ts.isIdentifier(b.name) ? b.name.text : null;

const moduleDe = (n: ts.Node): string | null => {
  if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier) {
    return ts.isStringLiteral(n.moduleSpecifier) ? n.moduleSpecifier.text : "";
  }
  if (ts.isImportTypeNode(n)) return n.argument.getText().replace(/["'`]/g, "");
  if (ts.isExternalModuleReference(n)) return n.expression.getText().replace(/["'`]/g, "");
  return null;
};

const estChargementDynamique = (n: ts.Node): n is ts.CallExpression =>
  ts.isCallExpression(n) &&
  (n.expression.kind === ts.SyntaxKind.ImportKeyword ||
    (ts.isIdentifier(n.expression) && n.expression.text === "require"));

/** `import * as x` ou `export *`. */
const estImportGlobal = (n: ts.Node): boolean =>
  ts.isImportDeclaration(n)
    ? n.importClause?.namedBindings !== undefined &&
      ts.isNamespaceImport(n.importClause.namedBindings)
    : ts.isExportDeclaration(n) &&
      (n.exportClause === undefined || ts.isNamespaceExport(n.exportClause));

/** Le nom local est-il le filtre `HORS_ESSAI`, importé du module d'essai et de lui seul ? */
const estFiltreHorsEssai = (arbre: ts.SourceFile, nomLocal: string): boolean =>
  arbre.statements.some((n) => {
    if (!ts.isImportDeclaration(n) || moduleDe(n) !== MODULE_ESSAI) return false;
    const noms = n.importClause?.namedBindings;
    return (
      noms !== undefined &&
      ts.isNamedImports(noms) &&
      noms.elements.some(
        (el) =>
          el.name.text === nomLocal && (el.propertyName ?? el.name).text === FILTRE_HORS_ESSAI,
      )
    );
  });

// ── 1. Dans le dossier de l'espace client ────────────────────────────────────

/** Les fautes d'un fichier du dossier. `fichier` : son chemin relatif au dossier. */
export function fautes(fichier: string, source: string): string[] {
  const arbre = ts.createSourceFile(fichier, source, ts.ScriptTarget.Latest, true);
  const valeurs = valeursDe(arbre);
  const trouvees: string[] = [];

  // Les noms locaux qui désignent la session d'une inscription.
  const sessions = new Set<string>();
  const estSession = (e: ts.Expression): boolean => {
    const x = nu(e);
    if (ts.isIdentifier(x)) return sessions.has(x.text);
    return acces(x, valeurs)?.nom === "session";
  };
  for (let avant = -1; avant !== sessions.size;) {
    avant = sessions.size;
    parcourir(arbre, (n) => {
      if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer) {
        if (estSession(n.initializer)) sessions.add(n.name.text);
      }
      if (ts.isBindingElement(n) && ts.isIdentifier(n.name) && nomLie(n, valeurs) === "session") {
        sessions.add(n.name.text);
      }
    });
  }

  /** Un filtre posé sur `session` : le client n'y va jamais sans dire intra ou inter. */
  const lireFiltreDeSession = (e: ts.Expression, vus: readonly string[]): void => {
    const x = nu(e);
    if (ts.isObjectLiteralExpression(x)) {
      const noms = x.properties.map((p) => (p.name ? nomDe(p.name, valeurs) : ""));
      if (noms.includes("select") || noms.includes("include")) return;
      const ditIntraOuInter = x.properties.some(
        (p) =>
          ts.isPropertyAssignment(p) &&
          nomDe(p.name, valeurs) === "interEntreprises" &&
          [ts.SyntaxKind.TrueKeyword, ts.SyntaxKind.FalseKeyword].includes(nu(p.initializer).kind),
      );
      if (noms.includes("clientId") && !ditIntraOuInter) trouvees.push("client de session seul");
      for (const p of x.properties) {
        const nom = p.name ? nomDe(p.name, valeurs) : "";
        if (ts.isSpreadAssignment(p)) lireFiltreDeSession(p.expression, vus);
        else if (["is", "isNot", "AND", "OR", "NOT"].includes(nom ?? "")) {
          if (ts.isPropertyAssignment(p)) lireFiltreDeSession(p.initializer, vus);
          else trouvees.push("filtre de session illisible");
        }
      }
    } else if (ts.isArrayLiteralExpression(x)) {
      for (const el of x.elements) {
        lireFiltreDeSession(ts.isSpreadElement(el) ? el.expression : el, vus);
      }
    } else if (ts.isConditionalExpression(x)) {
      lireFiltreDeSession(x.whenTrue, vus);
      lireFiltreDeSession(x.whenFalse, vus);
    } else if (ts.isIdentifier(x) && valeurs.has(x.text)) {
      if (vus.includes(x.text)) return;
      for (const v of valeurs.get(x.text) ?? []) lireFiltreDeSession(v, [...vus, x.text]);
    } else if (ts.isIdentifier(x) && estFiltreHorsEssai(arbre, x.text)) {
      return;
    } else if (x.kind !== ts.SyntaxKind.TrueKeyword && x.kind !== ts.SyntaxKind.NullKeyword) {
      trouvees.push("filtre de session illisible");
    }
  };

  const lireImport = (n: ts.Node, cible: string): void => {
    if (/prisma/i.test(cible)) {
      const typeSeul =
        ts.isImportTypeNode(n) || (ts.isImportDeclaration(n) && n.importClause?.isTypeOnly);
      if (fichier !== MODULE_PERIMETRE || !typeSeul) trouvees.push("import de Prisma");
    }
    if (estImportGlobal(n) && /financements/.test(cible)) {
      trouvees.push("import global de la facturation");
    }
    const interne = /^\.\/[\w-]+$/.test(cible);
    if (!interne && !(IMPORTS_EXTERIEURS[fichier] ?? []).includes(cible)) {
      trouvees.push(`import hors liste ${cible}`);
    }
  };

  parcourir(arbre, (n) => {
    // Noms interdits, écrits ou reconstitués.
    const nom = ts.isIdentifier(n) ? n.text : ts.isExpression(n) ? texteDe(n, valeurs) : null;
    const interdit = nom === null ? undefined : NOMS_INTERDITS.get(nom);
    if (interdit) trouvees.push(interdit);
    if (ts.isComputedPropertyName(n) && ts.isObjectLiteralElement(n.parent)) {
      if (
        ts.isObjectLiteralExpression(n.parent.parent) &&
        texteDe(n.expression, valeurs) === null
      ) {
        trouvees.push("clé calculée illisible");
      }
    }

    // Écriture d'un filtre de session.
    if (ts.isPropertyAssignment(n) && nomDe(n.name, valeurs) === "session") {
      lireFiltreDeSession(n.initializer, []);
    }
    if (ts.isShorthandPropertyAssignment(n) && n.name.text === "session") {
      lireFiltreDeSession(n.name, []);
    }
    if (
      ts.isBinaryExpression(n) &&
      n.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      acces(n.left, valeurs)?.nom === "session"
    ) {
      lireFiltreDeSession(n.right, []);
    }

    // Lecture du client de la session.
    if (fichier !== MODULE_PERIMETRE) {
      const lu = acces(n, valeurs);
      const parAcces = lu !== undefined && lu.nom === "clientId" && estSession(lu.objet);
      const parLiaison =
        ts.isObjectBindingPattern(n) &&
        n.elements.some((b) => nomLie(b, valeurs) === "clientId") &&
        ((ts.isVariableDeclaration(n.parent) &&
          n.parent.initializer !== undefined &&
          estSession(n.parent.initializer)) ||
          (ts.isBindingElement(n.parent) && nomLie(n.parent, valeurs) === "session"));
      if (parAcces || parLiaison) trouvees.push("client de session lu hors du périmètre");
    }

    const cible = moduleDe(n);
    if (cible !== null) lireImport(n, cible);
    if (estChargementDynamique(n)) trouvees.push("import dynamique");
    if (ts.isIdentifier(n) && ["globalThis", "eval"].includes(n.text)) {
      trouvees.push("accès global");
    }
  });
  return [...new Set(trouvees)];
}

// ── 2. Dans tout `src` ───────────────────────────────────────────────────────

export const DOSSIER_DANS_SRC = "server/qualiopi/espace-client/";
const CHEMIN_PERIMETRE = DOSSIER_DANS_SRC + MODULE_PERIMETRE;
const CHEMIN_PIECES = DOSSIER_DANS_SRC + MODULE_PIECES;

/** Un module du dossier, vu d'un fichier de `src` : par l'alias `@/` ou par un chemin relatif. */
function vientDuDossier(fichier: string, cible: string): boolean {
  if (/qualiopi\/espace-client(?:\/|$)/.test(cible)) return true;
  const chemin = cible.startsWith("@/")
    ? cible.slice(2)
    : /^\.\.?(?:\/|$)/.test(cible)
      ? `${path.posix.dirname(fichier)}/${cible}`
      : null;
  return chemin !== null && `${path.posix.normalize(chemin)}/`.startsWith(DOSSIER_DANS_SRC);
}

/**
 * Les SEULES mentions permises de la lecture nominative : sa définition ; et, dans
 * `pieces-visibles.ts`, son import sans renommage et son appel direct dans `clausesPiecesPour`.
 */
function mentionPermise(fichier: string, n: ts.Node): boolean {
  if (fichier === CHEMIN_PERIMETRE)
    return ts.isFunctionDeclaration(n.parent) && n.parent.name === n;
  if (fichier !== CHEMIN_PIECES) return false;
  if (ts.isImportSpecifier(n.parent)) return n.parent.propertyName === undefined;
  if (!ts.isCallExpression(n.parent) || n.parent.expression !== n) return false;
  let porte: ts.Node | undefined = n.parent;
  while (porte && !ts.isFunctionLike(porte)) porte = porte.parent;
  return (
    porte !== undefined && ts.isFunctionDeclaration(porte) && porte.name?.text === PORTE_DES_PIECES
  );
}

/** Un périmètre fabriqué à la main, ou une lecture nominative qui contourne les rôles. */
export function contournements(fichier: string, source: string): string[] {
  if (!/PerimetreClient|documentsNominatifsVisiblesPar|espace-client/.test(source)) {
    if (!fichier.startsWith(DOSSIER_DANS_SRC)) return [];
  }
  const estTest = fichier.includes("__tests__");
  const genre = fichier.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const arbre = ts.createSourceFile(fichier, source, ts.ScriptTarget.Latest, true, genre);
  const valeurs = valeursDe(arbre);
  const trouvees: string[] = [];

  // Les noms du fichier qui mènent au type scellé, et les fonctions du dossier (`typeof f`).
  const types = new Set([TYPE_PERIMETRE]);
  const fonctions = new Set<string>();
  parcourir(arbre, (n) => {
    if (!ts.isImportDeclaration(n) || !vientDuDossier(fichier, moduleDe(n) ?? "")) return;
    const liens = n.importClause?.namedBindings;
    if (liens && ts.isNamespaceImport(liens)) fonctions.add(liens.name.text);
    if (liens && ts.isNamedImports(liens)) {
      for (const s of liens.elements) {
        fonctions.add(s.name.text);
        if ((s.propertyName ?? s.name).text === TYPE_PERIMETRE) types.add(s.name.text);
      }
    }
  });
  const mene = (t: ts.Node): boolean => {
    let oui = false;
    parcourir(t, (n) => {
      if (ts.isIdentifier(n) && types.has(n.text)) oui = true;
      if (ts.isTypeQueryNode(n)) {
        let tete: ts.EntityName = n.exprName;
        while (ts.isQualifiedName(tete)) tete = tete.left;
        if (fonctions.has(tete.text)) oui = true;
      }
      if (ts.isImportTypeNode(n) && vientDuDossier(fichier, moduleDe(n) ?? "") && n.isTypeOf) {
        oui = true;
      }
    });
    return oui;
  };
  for (let avant = -1; avant !== types.size;) {
    avant = types.size;
    parcourir(arbre, (n) => {
      if (ts.isTypeAliasDeclaration(n) && !types.has(n.name.text) && mene(n.type)) {
        types.add(n.name.text);
      }
      if (ts.isInterfaceDeclaration(n) && (n.heritageClauses ?? []).some(mene)) {
        types.add(n.name.text);
      }
    });
  }
  const estAveugle = (e: ts.Expression): boolean => {
    let x = e;
    while (ts.isParenthesizedExpression(x) || ts.isNonNullExpression(x)) x = x.expression;
    return (
      (ts.isAsExpression(x) || ts.isTypeAssertionExpression(x)) &&
      [ts.SyntaxKind.AnyKeyword, ts.SyntaxKind.NeverKeyword].includes(x.type.kind)
    );
  };

  parcourir(arbre, (n) => {
    if (fichier !== CHEMIN_PERIMETRE) {
      const fabrique =
        ((ts.isAsExpression(n) || ts.isTypeAssertionExpression(n)) && mene(n.type)) ||
        (ts.isTypePredicateNode(n) && n.type !== undefined && mene(n.type)) ||
        (ts.isCallExpression(n) && (n.typeArguments ?? []).some(mene)) ||
        (ts.isVariableDeclaration(n) &&
          n.type !== undefined &&
          mene(n.type) &&
          n.initializer !== undefined &&
          estAveugle(n.initializer)) ||
        (ts.isCallExpression(n) &&
          ts.isIdentifier(n.expression) &&
          fonctions.has(n.expression.text) &&
          n.arguments[0] !== undefined &&
          estAveugle(n.arguments[0]));
      if (fabrique) trouvees.push("périmètre fabriqué");

      const exporte = (d: ts.HasModifiers): boolean =>
        (ts.getModifiers(d) ?? []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
      const aliasExporte =
        ((ts.isTypeAliasDeclaration(n) && !ts.isTypeLiteralNode(n.type)) ||
          ts.isInterfaceDeclaration(n)) &&
        exporte(n) &&
        types.has(n.name.text);
      const reexport = ts.isExportSpecifier(n) && types.has((n.propertyName ?? n.name).text);
      if (aliasExporte || reexport) trouvees.push("type du périmètre réexporté");
    }

    const nom = ts.isIdentifier(n) ? n.text : ts.isExpression(n) ? texteDe(n, valeurs) : null;
    if (nom === PIECES_NOMINATIVES && !estTest && !mentionPermise(fichier, n)) {
      trouvees.push("pièces nominatives lues hors de clausesPiecesPour");
    }

    // Un import global rend tous les noms atteignables sans les écrire.
    if (!estTest) {
      const cible = estChargementDynamique(n)
        ? n.arguments[0] && texteDe(n.arguments[0], valeurs)
        : estImportGlobal(n) || ts.isExternalModuleReference(n)
          ? moduleDe(n)
          : null;
      if (cible && vientDuDossier(fichier, cible)) trouvees.push("import global du périmètre");
    }
  });
  return [...new Set(trouvees)];
}
