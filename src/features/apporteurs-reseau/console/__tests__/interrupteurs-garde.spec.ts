// Garde de l'écran « Interrupteurs » : ce qu'il annonce doit correspondre au code de `src`.
//  1. une clé ou une variable annoncée « sans effet » ne doit être lue nulle part ;
//  2. toute variable APPORTEUR_* ou APPORTEURS_* lue doit figurer au registre, sauf exception motivée.
// L'analyse porte sur l'arbre du code (TypeScript), pas sur le texte : un commentaire ne compte pas.
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import ts from "typescript";
import { describe, expect, it } from "vitest";

import { CLES_EQUIPE } from "@/server/equipe/interrupteurs";
import {
  NON_BRANCHES,
  VARIABLES_APPORTEUR,
  VARIABLES_NON_BRANCHEES,
} from "../interrupteurs-registre";

/** Variables lues par le code mais qui ne sont pas des interrupteurs oui/non. */
const EXCEPTIONS: Readonly<Record<string, string>> = {
  APPORTEUR_VERIFIER_PLAFOND: "nombre de vérifications par jour, pas un interrupteur",
  APPORTEUR_ANNUAIRE_PLAFOND: "nombre de demandes à l'annuaire par jour, pas un interrupteur",
  APPORTEUR_ESPACE_V10_PILOTES:
    "liste d'identifiants d'apporteurs ; l'écran n'en affiche que le nombre",
  APPORTEUR_PAIEMENT_TELEGRAM_ADMINS: "liste de comptes Telegram autorisés, pas un interrupteur",
  APPORTEUR_EMAILS_ESSAI_ADRESSE:
    "adresse des e-mails d'essai, pas un interrupteur ; l'écran ne la montre pas",
  APPORTEUR_CHALLENGES_PRIX_MINIMUM_CENTS:
    "montant lu par le calcul des primes, pas un interrupteur",
};

/** Le registre cite les clés pour les classer : ce ne sont pas des lectures. */
const REGISTRE = "src/features/apporteurs-reseau/console/interrupteurs-registre.ts";
/** Déclaration typée des variables d'environnement : ce n'est pas un usage. */
const DECLARATION_ENV = "src/env.ts";

const NOM_VARIABLE = /^APPORTEURS?_[A-Z0-9_]+$/;

interface Lectures {
  /** Noms de propriété de `CLES_EQUIPE` ou chaînes « equipe.x » lus. */
  cles: Set<string>;
  variables: Set<string>;
}

function lecturesDe(fichier: string, code: string): Lectures {
  const lus: Lectures = { cles: new Set(), variables: new Set() };
  const source = ts.createSourceFile(fichier, code, ts.ScriptTarget.Latest, true);
  const alias = new Set(["CLES_EQUIPE"]);
  const estEnv = (e: ts.Expression): boolean =>
    (ts.isIdentifier(e) && e.text === "env") ||
    (ts.isPropertyAccessExpression(e) && e.name.text === "env");
  const variable = (nom: string): void => {
    if (NOM_VARIABLE.test(nom) && fichier !== DECLARATION_ENV) lus.variables.add(nom);
  };
  const visiter = (n: ts.Node): void => {
    // `[CLES_EQUIPE.x]: …` range un libellé, ce n'est pas une lecture.
    if (ts.isComputedPropertyName(n)) return;
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer) {
      // La table des clés elle-même.
      if (n.name.text === "CLES_EQUIPE") return;
      if (ts.isIdentifier(n.initializer) && alias.has(n.initializer.text)) alias.add(n.name.text);
      if (ts.isStringLiteralLike(n.initializer)) variable(n.initializer.text);
    }
    if (ts.isPropertyAccessExpression(n)) {
      if (ts.isIdentifier(n.expression) && alias.has(n.expression.text)) lus.cles.add(n.name.text);
      if (estEnv(n.expression)) variable(n.name.text);
    }
    if (ts.isElementAccessExpression(n) && ts.isStringLiteralLike(n.argumentExpression)) {
      if (estEnv(n.expression)) variable(n.argumentExpression.text);
    }
    if (ts.isBindingElement(n)) variable((n.propertyName ?? n.name).getText(source));
    if (ts.isStringLiteralLike(n) && /^equipe\.[a-z0-9_.]+$/.test(n.text)) lus.cles.add(n.text);
    ts.forEachChild(n, visiter);
  };
  visiter(source);
  return lus;
}

/** Problèmes trouvés dans un ensemble de sources (chemin → code). */
function controler(
  sources: ReadonlyMap<string, string>,
  nonBranches: ReadonlySet<string> = NON_BRANCHES,
): string[] {
  const clesLues = new Map<string, string>();
  const variablesLues = new Map<string, string>();
  for (const [fichier, code] of sources) {
    if (fichier === REGISTRE) continue;
    const l = lecturesDe(fichier, code);
    for (const c of l.cles) clesLues.set(c, fichier);
    for (const v of l.variables) variablesLues.set(v, fichier);
  }
  const problemes: string[] = [];
  for (const [prop, cle] of Object.entries(CLES_EQUIPE)) {
    if (!nonBranches.has(cle)) continue;
    const ou = clesLues.get(prop) ?? clesLues.get(cle);
    if (ou) problemes.push(`${cle} est annoncée « sans effet » mais lue dans ${ou}`);
  }
  for (const nom of VARIABLES_NON_BRANCHEES) {
    const ou = variablesLues.get(nom);
    if (ou) problemes.push(`${nom} est annoncée « sans effet » mais lue dans ${ou}`);
  }
  const connues = new Set(VARIABLES_APPORTEUR.map((v) => v.nom));
  for (const [nom, ou] of variablesLues) {
    if (!connues.has(nom) && !(nom in EXCEPTIONS)) {
      problemes.push(`${nom} est lue dans ${ou} mais absente du registre`);
    }
  }
  return problemes.sort();
}

function sourcesDeSrc(): Map<string, string> {
  const racine = process.cwd();
  const sources = new Map<string, string>();
  const parcourir = (dossier: string): void => {
    for (const e of readdirSync(path.join(racine, dossier), { withFileTypes: true })) {
      const chemin = `${dossier}/${e.name}`;
      if (e.isDirectory()) {
        if (e.name !== "__tests__") parcourir(chemin);
      } else if (/\.tsx?$/.test(e.name) && !/\.(spec|test)\.tsx?$/.test(e.name)) {
        const code = readFileSync(path.join(racine, chemin), "utf8");
        if (/APPORTEURS?_|CLES_EQUIPE|equipe\./.test(code)) sources.set(chemin, code);
      }
    }
  };
  parcourir("src");
  return sources;
}

describe("garde de l'écran « Interrupteurs »", () => {
  const sources = sourcesDeSrc();

  it("le code de src est d'accord avec l'écran", () => {
    expect(sources.size).toBeGreaterThan(50);
    expect(controler(sources)).toEqual([]);
  }, 60_000);

  it("chaque exception est motivée et encore lue", () => {
    const lues = new Set<string>();
    for (const [f, code] of sources) for (const v of lecturesDe(f, code).variables) lues.add(v);
    for (const [nom, motif] of Object.entries(EXCEPTIONS)) {
      expect(motif.length).toBeGreaterThan(10);
      expect(lues).toContain(nom);
    }
  }, 60_000);

  it("rougit : une clé « sans effet » lue, directement ou par un alias ou par sa chaîne", () => {
    // Aucune clé n'est « sans effet » aujourd'hui : on en déclare une pour éprouver la garde.
    const annoncees = new Set<string>([CLES_EQUIPE.consoleAppels]);
    for (const code of [
      "interrupteurEquipeActif(CLES_EQUIPE.consoleAppels);",
      "const C = CLES_EQUIPE; lire([C.consoleAppels]);",
      'interrupteurEquipeActif("equipe.console_appels");',
    ]) {
      expect(controler(new Map([["src/x.ts", code]]), annoncees)).toEqual([
        "equipe.console_appels est annoncée « sans effet » mais lue dans src/x.ts",
      ]);
    }
  });

  it("rougit : une variable « sans effet » lue, ou une variable absente du registre", () => {
    expect(
      controler(
        new Map([["src/x.ts", 'process.env.APPORTEUR_ESPACE_DEMARRAGE_ENABLED === "true";']]),
      ),
    ).toEqual([
      "APPORTEUR_ESPACE_DEMARRAGE_ENABLED est annoncée « sans effet » mais lue dans src/x.ts",
    ]);
    for (const code of [
      'process.env.APPORTEURS_NOUVEAU === "true";',
      'env["APPORTEURS_NOUVEAU"];',
      "const { APPORTEURS_NOUVEAU } = process.env;",
      'const NOM = "APPORTEURS_NOUVEAU"; process.env[NOM];',
    ]) {
      expect(controler(new Map([["src/x.ts", code]]))).toEqual([
        "APPORTEURS_NOUVEAU est lue dans src/x.ts mais absente du registre",
      ]);
    }
  });

  it("ne compte ni un commentaire ni un libellé rangé sous la clé", () => {
    const code = `
      // process.env.APPORTEURS_NOUVEAU et CLES_EQUIPE.consoleAppels
      const libelles = { [CLES_EQUIPE.consoleAppels]: "x" };
    `;
    const annoncees = new Set<string>([CLES_EQUIPE.consoleAppels]);
    expect(controler(new Map([["src/x.ts", code]]), annoncees)).toEqual([]);
  });
});
