/**
 * Train 11, lot 2 : un résultat juste lu dans le tableau (ligne et colonne nommées) n'est plus
 * refusé, et un résultat faux l'est toujours. Chiffres inventés.
 */
import { describe, expect, it } from "vitest";
import { marquerBlocsExemple } from "../blocs-exemple";

const HYPOTHESES =
  "<p>Hypothèses de calcul : prix de vente 24 000 € HT par lot ; contrôle 660 € ; reprise 400 €.</p>";
const ligne = (...c: string[]) => `<tr>${c.map((x) => `<td>${x}</td>`).join("")}</tr>`;
const TABLEAU = `<table><thead><tr><th>Poste</th><th>Défaut qui revient</th><th>Première année</th><th>Années suivantes</th></tr></thead><tbody>${ligne("Coûts", "18 101,60 €", "17 965,40 €", "16 100 €")}${ligne("Marge", "5 898,40 €", "6 034,60 €", "7 900 €")}</tbody></table>`;

const admise = (phrase: string): boolean => {
  const segments = `${HYPOTHESES}${TABLEAU}<p>${phrase}</p>`.split(/(?=<(?:p|li|td|h2|h3)[\s>])/i);
  return marquerBlocsExemple(segments).at(-1) === true;
};

describe("lot 2 : les résultats justes passent", () => {
  it.each([
    "Avec le défaut qui revient, la marge est de 5 898,40 €.",
    "La première année, la marge atteint 6 034,60 €.",
    "Les années suivantes, la marge atteint 7 900 €.",
    "La première année, la marge gagne 136,20 €.",
    "Les années suivantes, le gain de marge est de 2 001,60 €.",
    "La marge passe à 6 034,60 € la première année et à 7 900 € les années suivantes.",
    "La première année, la marge passe à 6 034,60 €, puis à 7 900 € les années suivantes.",
    "La première année, l'écart de marge est de 136,20 €.",
    "Les années suivantes, la marge compte 2 001,60 € de plus.",
    "Pour ces séries, la marge est de 7 900 €.",
  ])("%s", (phrase) => {
    expect(admise(phrase)).toBe(true);
  });
});

describe("lot 2 : les résultats faux restent refusés", () => {
  it.each([
    "Les années suivantes, la marge atteint 7 950 €.",
    "Les années suivantes, la marge monterait à 16 100 €.",
    "Pour ces séries, la marge monterait à 16 100 €.",
    "La première année, la marge a un écart de 660 €.",
    "Pour ces séries, la marge a un écart de 660 €.",
    "Pour ces séries, l'écart atteint 660 €.",
    "La première année, la marge atteint 7 900 €.",
    "Pour ces séries, la première année, la marge atteint 7 900 €.",
    "La marge est de 7 900 € la première année et de 6 034,60 € les années suivantes.",
    "La première année, la marge est de 7 900 €, puis de 6 034,60 € les années suivantes.",
    "La marge atteint 400 €.",
    "La marge atteint 6 034,60 €.",
    "La première année, la marge atteint 136,20 €.",
    "La première année, la marge gagne 6 034,60 €.",
    "La première année, la marge baisse de 136,20 €.",
    "La première année, le gain de marge atteint 2 001,60 €.",
    "La première année, la marge atteint 6 034,60 € grâce à l'IA.",
  ])("%s", (phrase) => {
    expect(admise(phrase)).toBe(false);
  });
});
