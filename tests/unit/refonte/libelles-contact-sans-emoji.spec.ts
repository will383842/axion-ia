/**
 * Charte § 11 : aucun émoji ni tiret long dans les libellés du formulaire de contact.
 * Lit la source sans la rendre : couvre aussi les libellés que le rendu initial ne montre pas
 * (succès, erreurs, pièces jointes), que `contact-sujets-sans-emoji.spec.tsx` ne voit pas.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const FICHIER = join(process.cwd(), "src/components/forms/UnifiedContactForm.tsx");
const EMOJI = /\p{Extended_Pictographic}/u;
const TIRET_LONG = /\u2014/;

/** Textes de l'objet LABELS (chaînes et gabarits), sans les commentaires du code. */
function libelles(): string[] {
  const source = ts.createSourceFile(
    FICHIER,
    readFileSync(FICHIER, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const textes: string[] = [];
  const collecter = (noeud: ts.Node): void => {
    if (
      ts.isStringLiteralLike(noeud) ||
      ts.isTemplateHead(noeud) ||
      ts.isTemplateMiddleOrTemplateTail(noeud)
    ) {
      textes.push(noeud.text);
    }
    ts.forEachChild(noeud, collecter);
  };
  for (const instruction of source.statements) {
    if (!ts.isVariableStatement(instruction)) continue;
    for (const declaration of instruction.declarationList.declarations) {
      if (declaration.name.getText(source) === "LABELS" && declaration.initializer) {
        collecter(declaration.initializer);
      }
    }
  }
  return textes;
}

describe("libellés du formulaire de contact : ni émoji, ni tiret long", () => {
  const textes = libelles();

  it("l'objet LABELS est bien lu, en français et en anglais", () => {
    expect(textes).toEqual(expect.arrayContaining(["Journée IA", "AI Day", "Support client"]));
  });

  it("aucun émoji", () => {
    expect(textes.filter((t) => EMOJI.test(t))).toEqual([]);
  });

  it("aucun tiret long", () => {
    expect(textes.filter((t) => TIRET_LONG.test(t))).toEqual([]);
  });
});
