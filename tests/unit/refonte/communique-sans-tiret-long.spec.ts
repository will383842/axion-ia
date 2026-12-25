/**
 * Charte Axion-IA.com : la page d'un communiqué (`/presse/[slug]`) n'a pas de tiret long « — »
 * dans ses textes, en français comme en anglais. Les commentaires du fichier ne comptent pas.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import ts from "typescript";
import { describe, expect, it } from "vitest";

const FICHIER = "src/app/[locale]/presse/[slug]/page.tsx";

/** Chaînes, gabarits et textes JSX du source, lus dans l'arbre syntaxique (donc sans commentaire). */
function textes(source: string): string[] {
  const trouves: string[] = [];
  const visiter = (noeud: ts.Node): void => {
    if (ts.isStringLiteralLike(noeud) || ts.isTemplateLiteralToken(noeud) || ts.isJsxText(noeud)) {
      trouves.push(noeud.text);
    }
    ts.forEachChild(noeud, visiter);
  };
  visiter(ts.createSourceFile("page.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX));
  return trouves;
}

const avecTiret = (source: string): string[] => textes(source).filter((t) => t.includes("—"));

describe("page d'un communiqué : aucun tiret long hors commentaires", () => {
  it("le fichier n'en contient plus", () => {
    const source = readFileSync(join(process.cwd(), FICHIER), "utf8");
    expect(textes(source).length).toBeGreaterThan(50);
    expect(avecTiret(source)).toEqual([]);
  });

  it("la lecture voit chaînes, gabarits et textes JSX, pas les commentaires", () => {
    const source =
      '// a — b\nconst x = <p title="c — d" lang={`${y} — e`}>{/* f — g */}h — i</p>;\n';
    expect(avecTiret(source)).toEqual(["c — d", " — e", "h — i"]);
  });
});
