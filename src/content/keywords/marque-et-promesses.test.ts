/**
 * Listes de mots-clés : nom de marque et formules refusées (lot 418, 23/12/2026).
 *
 * Porte sur les champs de TEXTE (titres, descriptions, H1, questions, variables) de tous les
 * fichiers du dossier. Les requêtes (`keyword`), identifiants et `urlCible` ne sont pas lus :
 * ce sont les recherches des internautes et la clé unique de la table `keywords`.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const CHAMPS = new Set([
  "h1",
  "metaTitle",
  "metaDescription",
  "h2Variants",
  "process",
  "resultat",
  "delai",
]);

/** « cabinet » désigne le bureau du CLIENT ou d'un partenaire : permis. */
const CABINET_DU_CLIENT = [
  /cabinets? (?:médica(?:l|ux)|comptables?|juridiques?|avocats|d['’]avocats|d['’]expertise[- ]comptable|expertise comptable)/gi,
  /cabinets? de conseil(?= en stratégie| IA complémentaire|\b.{0,3}offre)/gi,
  /partenariat cabinets? (?:de )?conseil/gi,
  /(?:dans|pour) (?:un|votre) cabinet(?= ?:| \?|$)/gi,
  /(?:logiciel de|workflow|en|propre|investissement IA) cabinet\b/gi,
  /dans un cabinet$/gi,
  /cabinets de 2 à 30 collaborateurs/gi,
  /grands cabinets$/gi,
];

const REFUS: ReadonlyArray<readonly [string, RegExp]> = [
  ["« Axion-IA » sans « .com »", /Axion[- ]?IA(?!\.com)/i],
  ["« vrais dossiers »", /vrais? dossiers?/i],
  [
    "devis avec délai",
    /devis\s+(?:écrit\s+|gratuit\s+|reçu\s+)?(?:(?:sous|en|en moins de)\s+)?\d+\s?h\b/i,
  ],
  ["délai en J+N", /\bJ\s?\+\s?\d/i],
  ["délai en heures", /\b(?:sous|en) (?:24|48|72) ?h(?:eures)?\b/i],
  ["« audit flash »", /audit flash/i],
  ["diagnostic en une demi-journée", /diagnostic en (?:1|une) demi/i],
  ["« formateurs experts »", /formateurs? experts?/i],
  ["« cabinet » pour se désigner", /cabinets?\b/i],
  ["accord « société … spécialisé »", /société[^.]*spécialisé(?!\p{L})/iu],
  ["phrase sans verbe « Des formateurs, »", /\. Des formateurs,/],
];

function refus(texte: string): string[] {
  const sansClient = CABINET_DU_CLIENT.reduce((t, motif) => t.replace(motif, "…"), texte);
  return REFUS.filter(([, motif]) => motif.test(sansClient)).map(([nom]) => nom);
}

function champsDeTexte(chemin: string): { ligne: number; texte: string }[] {
  const sf = ts.createSourceFile(
    chemin,
    readFileSync(chemin, "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  const out: { ligne: number; texte: string }[] = [];
  const visiter = (noeud: ts.Node): void => {
    if (ts.isStringLiteralLike(noeud) || ts.isTemplateExpression(noeud)) {
      let p: ts.Node | undefined = noeud.parent;
      while (p && !ts.isPropertyAssignment(p)) p = p.parent;
      if (p && CHAMPS.has(p.name.getText(sf))) {
        out.push({
          ligne: sf.getLineAndCharacterOfPosition(noeud.getStart(sf)).line + 1,
          texte: ts.isStringLiteralLike(noeud) ? noeud.text : noeud.getText(sf),
        });
      }
    }
    ts.forEachChild(noeud, visiter);
  };
  visiter(sf);
  return out;
}

const DOSSIER = join(__dirname);
const FICHIERS = readdirSync(DOSSIER).filter((f) => f.endsWith(".ts") && !f.includes(".test."));

describe("mots-clés : nom de marque et formules refusées", () => {
  it("reconnaît une faute et laisse passer le cabinet du client", () => {
    expect(refus("Axion-IA, cabinet IA : devis sous 48h, dès J+2")).toHaveLength(5);
    expect(refus("Axion-IA.com accompagne les cabinets d'avocats. Devis écrit.")).toEqual([]);
  });

  it("lit bien des champs de texte", () => {
    const total = FICHIERS.reduce((n, f) => n + champsDeTexte(join(DOSSIER, f)).length, 0);
    expect(total).toBeGreaterThan(3000);
  });

  it.each(FICHIERS)("%s", (fichier) => {
    const fautes = champsDeTexte(join(DOSSIER, fichier)).flatMap(({ ligne, texte }) =>
      refus(texte).map((nom) => `${ligne} ${nom} : ${texte}`),
    );
    expect(fautes).toEqual([]);
  });
});
