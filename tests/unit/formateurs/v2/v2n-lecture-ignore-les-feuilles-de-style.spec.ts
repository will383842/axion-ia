/**
 * Banc `@formateurs` : le texte lu dans un e-mail ne contient pas ses feuilles de style. Le contrôle de nuit
 * signalait le sélecteur `[x-apple-data-detectors]` comme un crochet non rempli.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { problemesDuTexte, texteDuHtml } from "../../../e2e/fixtures/formateurs/v2n-lecture";

const lus = (html: string) => problemesDuTexte(texteDuHtml(html));
const STYLE = "<style>a[x-apple-data-detectors] { color: inherit }</style>";

describe("texte d'un e-mail du banc formateurs", () => {
  it("un crochet dans <style> n'est pas signalé, attributs et majuscules compris", () => {
    expect(lus(`${STYLE}<p>Bonjour Camille.</p>`)).toEqual([]);
    expect(lus(`<STYLE type="text/css">\n[data-ogsc] .a {}\n</STYLE ><p>Bonjour.</p>`)).toEqual([]);
  });

  it("un vrai crochet hors <style> reste signalé, y compris juste après la balise", () => {
    expect(lus(`${STYLE}[Prénom], bonjour.`)).toEqual(["crochet non rempli « [Prénom] »"]);
    expect(lus(`${STYLE}<p>Le [date].</p>${STYLE}`)).toEqual(["crochet non rempli « [date] »"]);
    expect(lus(`<p>Le [lieu].</p>${STYLE}`)).toEqual(["crochet non rempli « [lieu] »"]);
  });

  it("les autres recherches sont inchangées", () => {
    expect(lus(`${STYLE}<p>Hello, null, votre salaire, statut_en_cours.</p>`)).toEqual([
      "anglais « Hello »",
      "technique « null »",
      "salariat « salaire »",
      "valeur brute « statut_en_cours »",
    ]);
  });

  it("le banc missions lit les e-mails par cette fonction", () => {
    const spec = readFileSync(
      resolve(
        __dirname,
        "../../../e2e/formateurs/v2n03-mission-et-honoraires-cote-formateur.spec.ts",
      ),
      "utf8",
    );
    expect(spec).toContain("texteDuHtml(r.texte)");
  });
});
