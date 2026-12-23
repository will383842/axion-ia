// @vitest-environment node
/**
 * AU9 — la version transmise à Partners change dès que la grille OU les règles de calcul changent.
 *
 * `EMPREINTE_REGLES` est une constante qui ENTRE dans `GRILLE_VERSION`. Ce test recalcule
 * l'empreinte depuis le code source des règles : modifier une règle le fait rougir, et le seul
 * moyen de le reverdir (recopier la nouvelle empreinte) change la version transmise. Il n'y a pas
 * de numéro à penser à augmenter.
 *
 * Le code couvert est la fermeture des déclarations atteintes depuis `payloadDevisSigne` dans les
 * trois fichiers ci-dessous. Commentaires, mise en forme et types n'y entrent pas. Une règle
 * déplacée dans un AUTRE fichier sort de la fermeture : `IMPORTS_ADMIS` rougit alors.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

import ts from "typescript";
import { describe, expect, it } from "vitest";

import { COMMERCIAL_COMMISSIONS } from "@/content/pricing";

import { EMPREINTE_REGLES, GRILLE_VERSION, versionDeLaGrille } from "../commission";

const PAYLOADS = "src/server/partners/payloads.ts";
const COMMISSION = "src/server/partners/commission.ts";
const MOTEUR = "src/features/apporteurs-reseau/regles.ts";
const MODULES: Readonly<Record<string, string>> = {
  "./commission": COMMISSION,
  "@/features/apporteurs-reseau/regles": MOTEUR,
};
/** La version elle-même : l'inclure ferait dépendre l'empreinte d'elle-même. */
const HORS_REGLES = ["GRILLE_VERSION"];
/**
 * Ce que les règles lisent ailleurs, et pourquoi ce n'est pas un trou :
 *  - `pricing.ts` : ses VALEURS entrent dans `versionDeLaGrille` (grille, paliers récurrents,
 *    forfait conférence) ; `commissionFormation` n'écrit qu'un libellé ;
 *  - `champsInterditsSelonFrontiere` : contrôle de sortie, aucun montant.
 */
const IMPORTS_ADMIS = [
  "COMMERCIAL_COMMISSIONS",
  "COMMISSION_CONFERENCE_EUR",
  "PRICING_CATEGORIES",
  "UN_A_UN_RECURRING_TIER",
  "champsInterditsSelonFrontiere",
  "commissionFormation",
];

type Sources = Readonly<Record<string, string>>;
const lire = (): Sources =>
  Object.fromEntries(
    [PAYLOADS, COMMISSION, MOTEUR].map((f) => [
      f,
      readFileSync(path.resolve(process.cwd(), f), "utf8"),
    ]),
  );

type Module = {
  declarations: Map<string, ts.Node>;
  imports: Map<string, { module: string; nom: string }>;
};

/** Les déclarations de premier niveau, types et commentaires retirés par la transpilation. */
function analyser(source: string): Module {
  const js = ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      removeComments: true,
    },
  }).outputText;
  const arbre = ts.createSourceFile("m.js", js, ts.ScriptTarget.ES2022, true, ts.ScriptKind.JS);
  const declarations = new Map<string, ts.Node>();
  const imports = new Map<string, { module: string; nom: string }>();
  for (const s of arbre.statements) {
    if (ts.isFunctionDeclaration(s) && s.name) declarations.set(s.name.text, s);
    else if (ts.isClassDeclaration(s) && s.name) declarations.set(s.name.text, s);
    else if (ts.isVariableStatement(s))
      for (const d of s.declarationList.declarations) declarations.set(d.name.getText(), d);
    else if (ts.isImportDeclaration(s)) {
      const nommes = s.importClause?.namedBindings;
      if (nommes && ts.isNamedImports(nommes))
        for (const e of nommes.elements)
          imports.set(e.name.text, {
            module: (s.moduleSpecifier as ts.StringLiteral).text,
            nom: (e.propertyName ?? e.name).text,
          });
    }
  }
  return { declarations, imports };
}

function reglesDe(sources: Sources) {
  const modules = new Map(Object.entries(sources).map(([f, s]) => [f, analyser(s)]));
  const vues = new Map<string, string>();
  const externes = new Set<string>();
  const suivre = (fichier: string, nom: string): void => {
    const m = modules.get(fichier)!;
    if (HORS_REGLES.includes(nom) || vues.has(`${fichier}#${nom}`)) return;
    const importe = m.imports.get(nom);
    if (importe) {
      const cible = MODULES[importe.module];
      if (cible) suivre(cible, importe.nom);
      else externes.add(importe.nom);
      return;
    }
    const noeud = m.declarations.get(nom);
    if (!noeud) return;
    const jetons: string[] = [];
    vues.set(`${fichier}#${nom}`, "");
    const visiter = (n: ts.Node): void => {
      if (n.getChildCount() === 0) jetons.push(n.getText());
      if (ts.isIdentifier(n)) {
        const p = n.parent;
        const simpleNomDeChamp =
          (ts.isPropertyAccessExpression(p) && p.name === n) ||
          (ts.isPropertyAssignment(p) && p.name === n);
        if (!simpleNomDeChamp) suivre(fichier, n.text);
      }
      n.getChildren().forEach(visiter);
    };
    visiter(noeud);
    vues.set(`${fichier}#${nom}`, jetons.join(" "));
  };
  suivre(PAYLOADS, "payloadDevisSigne");
  const canonique = [...vues].map(([cle, code]) => `${cle}\n${code}`).sort();
  return {
    noms: [...vues.keys()].map((c) => c.split("#")[1]!),
    externes: [...externes].sort(),
    empreinte: createHash("sha256")
      .update(canonique.join("\n\n"), "utf8")
      .digest("hex")
      .slice(0, 12),
  };
}

/** Les sources réelles, un extrait remplacé : l'extrait doit exister, sinon le témoin ne prouve rien. */
function muter(fichier: string, avant: string, apres: string): Sources {
  const sources = lire();
  expect(sources[fichier]).toContain(avant);
  return { ...sources, [fichier]: sources[fichier]!.replace(avant, apres) };
}

describe("AU9 — la version transmise couvre les règles du moteur", () => {
  it("🔴 les règles ont changé sans que la version transmise change", () => {
    const { empreinte } = reglesDe(lire());
    expect(
      EMPREINTE_REGLES,
      `Règles de commission modifiées : poser EMPREINTE_REGLES = "${empreinte}" dans ${COMMISSION}, ` +
        "puis republier la grille (pnpm exec tsx scripts/gates/grille-check.ts --publier).",
    ).toBe(empreinte);
  });

  it("l'empreinte des règles ENTRE dans la version transmise", () => {
    expect(GRILLE_VERSION).toBe(versionDeLaGrille(COMMERCIAL_COMMISSIONS));
    expect(versionDeLaGrille(COMMERCIAL_COMMISSIONS, "autres-regles")).not.toBe(GRILLE_VERSION);
  });

  it("la fermeture contient bien le moteur, la reconnaissance de ligne et les règles de devis", () => {
    const { noms, externes } = reglesDe(lire());
    for (const nom of [
      "calculerCommission",
      "calculerCommissionSelonGrille",
      "commissionFormationLongue",
      "quantiteSessions",
      "PALIERS_FORMATION",
      "PALIERS_FORMATION_LONGUE",
      "TAUX_BPS",
      "GRILLE_DE_LA_VERSION",
      "MOTS_RECURRENTS",
      "htLignesRecurrentesCents",
      "palierDuMoteur",
      "ligneDevis",
      "prixReferenceDeLaLigne",
      "remiseCompenseeParUneAutreLigne",
      "porteUneLigneNegative",
    ])
      expect(noms).toContain(nom);
    expect(externes).toEqual(IMPORTS_ADMIS);
  });

  it.each([
    ["un taux", MOTEUR, "implementation: 1500,", "implementation: 1600,"],
    ["un forfait de palier", MOTEUR, "forfaitCents: 25_000,", "forfaitCents: 26_000,"],
    ["l'arrondi", MOTEUR, "Math.round((p.forfaitCents * ht)", "Math.floor((p.forfaitCents * ht)"],
    ["un mot récurrent", MOTEUR, '"maintenance|abonnement|', '"maintenance|'],
    ["la grille d'un contrat", MOTEUR, '"2.8": "v3"', '"2.8": "v2"'],
    ["la durée d'un palier", COMMISSION, '[0.5, "-4h"]', '[0.25, "-4h"]'],
    ["le blocage d'un devis remisé", PAYLOADS, "l.montantHtCents !== 0 &&", ""],
  ])("témoin : changer %s change l'empreinte", (_nom, fichier, avant, apres) => {
    expect(reglesDe(muter(fichier, avant, apres)).empreinte).not.toBe(EMPREINTE_REGLES);
  });

  it("contre-témoin : un commentaire ou une fonction étrangère au calcul ne la change pas", () => {
    for (const s of [
      muter(MOTEUR, "export const TAUX_BPS", "// relu\nexport const   TAUX_BPS"),
      muter(MOTEUR, "PROTECTION_MOIS = 6", "PROTECTION_MOIS = 7"),
    ])
      expect(reglesDe(s).empreinte).toBe(reglesDe(lire()).empreinte);
  });
});
