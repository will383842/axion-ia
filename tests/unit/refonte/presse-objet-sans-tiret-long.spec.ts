/**
 * Charte Axion-IA.com : aucun tiret long dans la page presse 2027, objet d'e-mail prérempli compris.
 * Les fichiers sont lus comme du texte (aucun import de page) ; seuls comptent les chaînes,
 * les gabarits et les textes JSX, jamais les commentaires.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const DOSSIER = join(process.cwd(), "src/app/[locale]/presse/_v2027");
const FICHIERS = ["CorpsCommunique.tsx", "CorpsKit.tsx", "contenu-2027.ts"];

/** Tiret long, écrit tel quel ou en entité HTML (un texte JSX garde l'entité telle quelle). */
const TIRET_LONG = /—|&mdash;|&#8212;|&#x2014;/i;

/** Chaînes, morceaux de gabarits et textes JSX d'un source, avec leur ligne. */
function textes(nom: string, source: string): { ligne: number; texte: string }[] {
  const sf = ts.createSourceFile(nom, source, ts.ScriptTarget.Latest, true);
  const trouves: { ligne: number; texte: string }[] = [];
  const visiter = (n: ts.Node): void => {
    if (
      ts.isStringLiteralLike(n) ||
      ts.isTemplateHead(n) ||
      ts.isTemplateMiddleOrTemplateTail(n) ||
      ts.isJsxText(n)
    ) {
      trouves.push({
        ligne: sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1,
        texte: n.text,
      });
    }
    ts.forEachChild(n, visiter);
  };
  visiter(sf);
  return trouves;
}

const fautes = (nom: string, source: string) =>
  textes(nom, source).filter(({ texte }) => TIRET_LONG.test(texte));

describe("presse 2027 : ni texte ni objet d'e-mail avec un tiret long", () => {
  it.each(FICHIERS)("%s", (nom) => {
    const source = readFileSync(join(DOSSIER, nom), "utf8");
    expect(textes(nom, source).length).toBeGreaterThan(5);
    expect(fautes(nom, source)).toEqual([]);
  });

  it("le relevé voit chaînes, gabarits et textes JSX, pas les commentaires", () => {
    const source = [
      "// commentaire — ignoré",
      'const a = "a — b";',
      "const b = `c — ${a} — d ${a} — e`;",
      "const c = <p>f — g</p>;",
      "const d = <p>h &mdash; i</p>;",
    ].join("\n");
    expect(fautes("essai.tsx", source).map(({ ligne }) => ligne)).toEqual([2, 3, 3, 3, 4, 5]);
  });
});
