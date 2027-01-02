/**
 * Lot 0-G2 — chaque action serveur du nouvel espace (`J/_v10/**`) est AUSSI appelée par un écran de
 * l'espace actuel. Sinon, revenir à l'espace actuel (retirer un dossier des pilotes, ou éteindre le
 * réglage) ferait perdre un geste. Les manques connus sont nommés et datés dans `EXCEPTIONS` : un manque
 * neuf fait rougir, une exception devenue inutile aussi (la retirer dans le même commit).
 *
 * Comment c'est lu (dans les sources, sans rien exécuter) :
 *  - actions V10 = les exports des modules `"use server"` rangés sous `_v10`, et toute action importée,
 *    directement ou non, par un fichier de `_v10` ;
 *  - actions de l'espace actuel = celles atteintes depuis les écrans (`page`, `layout`…) de
 *    `src/app/apporteur`, SANS jamais entrer dans `_v10` ;
 *  - une action V10 qui ne fait que DÉLÉGUER à une action de l'espace actuel (aucun autre appel que le
 *    contrôle d'accès `acces` et `redirect`) compte comme connue.
 *
 * Limite : une page qui importerait une action uniquement pour la passer à une vue V10 la ferait compter
 * comme « actuelle ». Aucune ne le fait à l'écriture de ce test.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, posix } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const APP = "src/app/apporteur";
const V10 = `${APP}/dossier/[id]/[jeton]/_v10`;
const PHOTO = `${V10}/photo/actions-photo`;

const EXCEPTIONS: readonly { action: string; depuis: string; raison: string }[] = [
  {
    action: `${APP}/dossier/[id]/[jeton]/demandes/garde-actions#formulaireGarde`,
    depuis: "2026-12-26",
    raison:
      "ancienne offre de priorité (avenant laissé éteint) : sa carte n'existe que dans le nouvel espace",
  },
  {
    action: `${APP}/dossier/[id]/[jeton]/_v10/declarer/actions#declarerDepuisAction`,
    depuis: "2026-12-28",
    raison: "déclarer depuis Trouver, Vérifier ou une demande : écrans du nouvel espace seul",
  },
  {
    action: `${PHOTO}#changerPhotoAction`,
    depuis: "2026-12-26",
    raison: "photo : déposer une photo n'existe que dans le nouvel espace",
  },
  {
    action: `${PHOTO}#revenirPhotoAction`,
    depuis: "2026-12-26",
    raison: "photo : revenir à la photo précédente n'existe que dans le nouvel espace",
  },
  {
    action: `${APP}/dossier/[id]/[jeton]/_v10/verifier/actions#verifierEntrepriseAction`,
    depuis: "2026-12-27",
    raison: "« Vérifier une entreprise » (lot 10-B) n'existe que dans le nouvel espace",
  },
  {
    action: `${APP}/dossier/[id]/[jeton]/_v10/annuaire/actions#effacerRechercheAction`,
    depuis: "2027-01-02",
    raison: "« Tout effacer » dans « Trouver des entreprises » n'existe que dans le nouvel espace",
  },
  {
    action: `${APP}/dossier/[id]/[jeton]/_v10/carnet/actions#ajouterDepuisAnnuaireAction`,
    depuis: "2026-12-28",
    raison: "« Ajouter à mon carnet » depuis « Trouver » n'existe que dans le nouvel espace",
  },
  {
    action: `${APP}/dossier/[id]/[jeton]/_v10/carnet/actions#transmettreContactAction`,
    depuis: "2026-12-28",
    raison: "« Transmettre » depuis le carnet (lot 10-E2) n'existe que dans le nouvel espace",
  },
  {
    action: `${APP}/dossier/[id]/[jeton]/_v10/annuaire/actions#chercherEntreprisesAction`,
    depuis: "2026-12-27",
    raison: "« Trouver des entreprises » (lot 10-F3) n'existe que dans le nouvel espace",
  },
  {
    action: `${APP}/dossier/[id]/[jeton]/_v10/annuaire/actions#voirFicheAction`,
    depuis: "2026-12-27",
    raison: "« Trouver des entreprises » (lot 10-F3) n'existe que dans le nouvel espace",
  },
  {
    action: `${APP}/dossier/[id]/[jeton]/_v10/carnet/actions#ajouterContactAction`,
    depuis: "2026-12-27",
    raison: "« Mon carnet » (lot 10-D3) n'existe que dans le nouvel espace",
  },
  {
    action: `${APP}/dossier/[id]/[jeton]/_v10/carnet/actions#modifierEntrepriseAction`,
    depuis: "2026-12-27",
    raison: "« Mon carnet » (lot 10-D3) n'existe que dans le nouvel espace",
  },
  {
    action: `${APP}/dossier/[id]/[jeton]/_v10/carnet/actions#ajouterPersonneAction`,
    depuis: "2026-12-27",
    raison: "« Mon carnet » (lot 10-D3) n'existe que dans le nouvel espace",
  },
  {
    action: `${APP}/dossier/[id]/[jeton]/_v10/carnet/actions#modifierPersonneAction`,
    depuis: "2026-12-27",
    raison: "« Mon carnet » (lot 10-D3) n'existe que dans le nouvel espace",
  },
  {
    action: `${APP}/dossier/[id]/[jeton]/_v10/carnet/actions#effacerPersonneAction`,
    depuis: "2026-12-27",
    raison: "« Mon carnet » (lot 10-D3) n'existe que dans le nouvel espace",
  },
  {
    action: `${APP}/dossier/[id]/[jeton]/_v10/carnet/actions#retirerEntrepriseAction`,
    depuis: "2026-12-27",
    raison: "« Mon carnet » (lot 10-D3) n'existe que dans le nouvel espace",
  },
  {
    action: `${APP}/dossier/[id]/[jeton]/_v10/carnet/actions#effacerCarnetAction`,
    depuis: "2026-12-27",
    raison: "« Mon carnet » (lot 10-D3) n'existe que dans le nouvel espace",
  },
  {
    action: `${APP}/dossier/[id]/[jeton]/_v10/carnet/actions#chercherCarnetAction`,
    depuis: "2026-12-29",
    raison: "recherche dans « Mon carnet » : n'existe que dans le nouvel espace",
  },
  {
    action: `${APP}/dossier/[id]/[jeton]/_v10/entreprises/completer-action#proposerComplementAction`,
    depuis: "2026-12-27",
    raison: "« Compléter une entreprise » (lot 10-C3) n'existe que dans le nouvel espace",
  },
];

const estTest = (f: string) => /\.(spec|test)\.tsx?$/.test(f) || f.includes("/__tests__/");

function fichiers(dossier: string): string[] {
  return readdirSync(dossier).flatMap((nom) => {
    const chemin = `${dossier}/${nom}`;
    if (statSync(chemin).isDirectory()) return fichiers(chemin);
    return /\.tsx?$/.test(nom) && !estTest(chemin) ? [chemin] : [];
  });
}

const cache = new Map<string, ts.SourceFile>();
function source(f: string): ts.SourceFile {
  let s = cache.get(f);
  if (!s) {
    s = ts.createSourceFile(f, readFileSync(f, "utf8"), ts.ScriptTarget.Latest, true);
    cache.set(f, s);
  }
  return s;
}

const serveur = (f: string) => {
  const [premiere] = source(f).statements;
  return (
    premiere !== undefined &&
    ts.isExpressionStatement(premiere) &&
    ts.isStringLiteral(premiere.expression) &&
    premiere.expression.text === "use server"
  );
};

function resoudre(depuis: string, module: string): string | null {
  const base = module.startsWith("@/")
    ? `src/${module.slice(2)}`
    : module.startsWith(".")
      ? posix.join(dirname(depuis), module)
      : null;
  if (base === null) return null;
  return (
    [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`].find(
      (c) => /\.tsx?$/.test(c) && existsSync(c),
    ) ?? null
  );
}

/** Imports et ré-exports de VALEURS d'un fichier : module résolu et noms pris (`*` = tout). */
function imports(f: string): { cible: string; noms: string[] }[] {
  const trouves: { module: string; noms: string[] }[] = [];
  const voir = (n: ts.Node): void => {
    if (ts.isImportDeclaration(n) && !n.importClause?.isTypeOnly) {
      const c = n.importClause;
      const lies = c?.namedBindings;
      const noms = !lies
        ? []
        : ts.isNamespaceImport(lies)
          ? ["*"]
          : lies.elements.filter((e) => !e.isTypeOnly).map((e) => (e.propertyName ?? e.name).text);
      if (c?.name) noms.push("default");
      trouves.push({ module: (n.moduleSpecifier as ts.StringLiteral).text, noms });
    } else if (ts.isExportDeclaration(n) && n.moduleSpecifier && !n.isTypeOnly) {
      const e = n.exportClause;
      trouves.push({
        module: (n.moduleSpecifier as ts.StringLiteral).text,
        noms:
          e && ts.isNamedExports(e)
            ? e.elements.map((x) => (x.propertyName ?? x.name).text)
            : ["*"],
      });
    } else if (
      ts.isCallExpression(n) &&
      n.expression.kind === ts.SyntaxKind.ImportKeyword &&
      n.arguments[0] &&
      ts.isStringLiteral(n.arguments[0])
    ) {
      trouves.push({ module: n.arguments[0].text, noms: ["*"] });
    }
    ts.forEachChild(n, voir);
  };
  voir(source(f));
  return trouves.flatMap(({ module, noms }) => {
    const cible = resoudre(f, module);
    return cible ? [{ cible, noms }] : [];
  });
}

function fonctionsExportees(f: string): ts.FunctionDeclaration[] {
  return source(f).statements.filter(
    (s): s is ts.FunctionDeclaration =>
      ts.isFunctionDeclaration(s) &&
      (ts.getModifiers(s)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword) ?? false),
  );
}

const cle = (f: string, nom: string) => `${f.replace(/\.tsx?$/, "")}#${nom}`;

/** Actions serveur atteintes depuis des racines, sans entrer dans les dossiers refusés. */
function actionsAtteintes(racines: string[], refuse: (f: string) => boolean): Set<string> {
  const vus = new Set<string>();
  const actions = new Set<string>();
  const file = [...racines];
  while (file.length > 0) {
    const f = file.pop()!;
    if (vus.has(f)) continue;
    vus.add(f);
    for (const { cible, noms } of imports(f)) {
      if (refuse(cible)) continue;
      if (serveur(cible))
        for (const nom of noms)
          for (const n of nom === "*" ? fonctionsExportees(cible).map((d) => d.name!.text) : [nom])
            actions.add(cle(cible, n));
      file.push(cible);
    }
  }
  return actions;
}

/** Vrai si la fonction ne fait que déléguer à une action connue de l'espace actuel. */
function delegue(f: string, fn: ts.FunctionDeclaration, actuelles: Set<string>): boolean {
  const connues = new Set(
    imports(f).flatMap(({ cible, noms }) => noms.filter((n) => actuelles.has(cle(cible, n)))),
  );
  const appels: string[] = [];
  const voir = (n: ts.Node): void => {
    if (ts.isCallExpression(n) || ts.isNewExpression(n)) appels.push(n.expression.getText());
    ts.forEachChild(n, voir);
  };
  if (fn.body) voir(fn.body);
  return (
    appels.some((a) => connues.has(a)) &&
    appels.every((a) => connues.has(a) || a === "acces" || a === "redirect")
  );
}

const fichiersV10 = fichiers(V10);
const ecransActuels = fichiers(APP).filter(
  (f) =>
    !f.startsWith(`${V10}/`) &&
    /\/(page|layout|template|default|error|not-found|loading|route)\.tsx?$/.test(f),
);
const actuelles = actionsAtteintes(ecransActuels, (f) => f.startsWith(`${V10}/`));

const definiesV10 = fichiersV10
  .filter(serveur)
  .flatMap((f) => fonctionsExportees(f).map((fn) => ({ f, fn })));
const actionsV10 = new Set([
  ...definiesV10.map(({ f, fn }) => cle(f, fn.name!.text)),
  ...actionsAtteintes(fichiersV10, () => false),
]);
const deleguees = new Set(
  definiesV10
    .filter(({ f, fn }) => delegue(f, fn, actuelles))
    .map(({ f, fn }) => cle(f, fn.name!.text)),
);
const manquantes = [...actionsV10].filter((a) => !actuelles.has(a) && !deleguees.has(a)).sort();

describe("les actions du nouvel espace sont connues de l'espace actuel", () => {
  it("la lecture des sources trouve bien les deux espaces", () => {
    expect(ecransActuels.length).toBeGreaterThan(15);
    expect(actionsV10).toContain(
      cle(`${APP}/dossier/[id]/[jeton]/actions-deconnexion`, "seDeconnecterAction"),
    );
    expect(actuelles).toContain(
      cle(`${APP}/dossier/[id]/[jeton]/actions-deconnexion`, "seDeconnecterAction"),
    );
    expect(actionsV10).toContain(`${PHOTO}#changerPhotoAction`);
  });

  it("aucune action en ligne (« use server » dans une fonction) sous _v10 : ce test ne la verrait pas", () => {
    expect(
      fichiersV10.filter((f) => /^[ \t]+["']use server["']/m.test(readFileSync(f, "utf8"))),
    ).toEqual([]);
  });

  it("toute action V10 est appelée par l'espace actuel, ou est une exception nommée", () => {
    const exceptions = new Set(EXCEPTIONS.map((e) => e.action));
    expect(manquantes.filter((a) => !exceptions.has(a))).toEqual([]);
  });

  it("aucune exception périmée, chacune datée", () => {
    for (const e of EXCEPTIONS) {
      expect(manquantes, `exception à retirer : ${e.action}`).toContain(e.action);
      expect(e.depuis).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });
});
