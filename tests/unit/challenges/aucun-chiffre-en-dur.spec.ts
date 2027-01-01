// Aucun montant, seuil, durée ni pourcentage de challenge écrit dans le code de la console et des
// modules « challenge » : tout vient de la base ou des réglages. L'analyse lit les TEXTES du code
// (chaînes, gabarits, texte affiché), pas les commentaires ni les calculs.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const RACINE = join(__dirname, "..", "..", "..");
const ADM = "src/app/[locale]/(admin)/[adminPrefix]/apporteurs/challenges";

// Le pourcentage en français s'écrit avec une espace : « 100% » d'une feuille de style n'en est pas un.
const CHIFFRE = /\d[\d\u00a0\u202f ]*(\s?(€|(Journées?|jours?)(?![a-zà-ÿ]))|[\u00a0\u202f ]%)/;

/** Textes déjà écrits avant ce lot, et la raison pour laquelle ils restent. */
const EXCEPTIONS: ReadonlyArray<{ fichier: string; texte: RegExp; motif: string }> = [
  {
    fichier: "challenge-messages.ts",
    texte: /« attend 30 jours après la remise du rapport »/,
    motif: "message du lot 5-A3 : exemple de phrase que le contrôle sait lire",
  },
  {
    fichier: "challenge-reglement-genere.ts",
    texte: /^1 Journée$/,
    motif: "accord au singulier : le nombre est testé égal à un",
  },
  {
    fichier: "apporteurs/challenges/[id]/page.tsx",
    texte: /Sous 30 jours/,
    motif: "nom d'une carte d'affiche existante, délai du contrat, déjà en service avant ce lot",
  },
  {
    fichier: "apporteurs/challenges/[id]/primes/page.tsx",
    texte: /30 jours après la remise du rapport/,
    motif: "message du lot 5-A2 ; même délai que la constante du contrôle avant validation",
  },
  {
    fichier: "_v10/annuaire/textes.ts",
    texte: /Pendant 30 jours, Axion-IA\.com ne démarche pas/,
    motif: "délai de l'article 3.5 du contrat, hors challenge, écrit avant ce lot",
  },
  {
    fichier: "_v10/textes-v10/commissions.ts",
    texte: /dans les 30 jours qui suivent la remise de son rapport/,
    motif: "même délai que la constante du contrôle avant validation, écrit avant ce lot",
  },
];

function fichiers(dossier: string, garde: (nom: string) => boolean): string[] {
  const trouves: string[] = [];
  for (const e of readdirSync(join(RACINE, dossier), { withFileTypes: true })) {
    const chemin = `${dossier}/${e.name}`;
    if (e.isDirectory()) {
      if (e.name !== "__tests__") trouves.push(...fichiers(chemin, garde));
    } else if (/\.tsx?$/.test(e.name) && garde(e.name)) trouves.push(chemin);
  }
  return trouves;
}

function chiffresEcrits(fichier: string, code: string): string[] {
  const source = ts.createSourceFile(fichier, code, ts.ScriptTarget.Latest, true);
  const trouves: string[] = [];
  const voir = (n: ts.Node): void => {
    if (
      ts.isStringLiteralLike(n) ||
      ts.isTemplateHead(n) ||
      ts.isTemplateMiddle(n) ||
      ts.isTemplateTail(n) ||
      ts.isJsxText(n)
    ) {
      if (CHIFFRE.test(n.text)) trouves.push(n.text.trim());
    }
    ts.forEachChild(n, voir);
  };
  voir(source);
  return trouves;
}

const CIBLES = [
  ...fichiers(ADM, () => true),
  ...fichiers("src/components/admin/apporteurs/challenges", () => true),
  ...fichiers("src/features/apporteurs-reseau", (nom) =>
    /^(challenge-|actions-challenges-)/.test(nom),
  ),
  ...fichiers("src/app/apporteur/dossier/[id]/[jeton]/_v10", () => true),
];

describe("aucun chiffre en dur", () => {
  it("les dossiers visés existent", () => {
    expect(CIBLES.length).toBeGreaterThan(10);
  });

  it("aucun texte du code ne porte un montant, une durée ou un pourcentage", () => {
    const problemes = CIBLES.flatMap((f) =>
      chiffresEcrits(f, readFileSync(join(RACINE, f), "utf8"))
        .filter((t) => !EXCEPTIONS.some((e) => f.endsWith(e.fichier) && e.texte.test(t)))
        .map((t) => `${f} : ${t}`),
    );
    expect(problemes).toEqual([]);
  });

  it("rougit sur un montant ajouté à la main, pas sur un commentaire ni un calcul", () => {
    expect(chiffresEcrits("a.tsx", "export const A = () => <p>Une prime de 111 € HT</p>;")).toEqual(
      ["Une prime de 111 € HT"],
    );
    expect(chiffresEcrits("a.ts", 'const t = "après 7 jours";')).toHaveLength(1);
    expect(chiffresEcrits("a.ts", "// 111 € et 7 jours\nconst n = 7 * 24;")).toEqual([]);
  });
});
