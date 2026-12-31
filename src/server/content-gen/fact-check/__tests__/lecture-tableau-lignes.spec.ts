/**
 * Relecture du train 11 : un montant est tenu à la ligne citée au plus près, et les colonnes
 * « sans l'IA » / « avec l'IA » ne passent pas pour un résultat attribué à l'outil. Chiffres inventés.
 */
import { describe, expect, it } from "vitest";
import { marquerBlocsExemple } from "../blocs-exemple";

const ligne = (...c: string[]) => `<tr>${c.map((x) => `<td>${x}</td>`).join("")}</tr>`;
const tableau = (colonnes: string[], lignes: string[][]) =>
  `<table><thead><tr><th>Poste</th>${colonnes.map((c) => `<th>${c}</th>`).join("")}</tr></thead><tbody>${lignes.map((l) => ligne(...l)).join("")}</tbody></table>`;

const admise = (table: string, phrase: string): boolean => {
  const hypotheses = "<p>Hypothèses de calcul : prix de vente 24 000 € HT par lot.</p>";
  const segments = `${hypotheses}${table}<p>${phrase}</p>`.split(/(?=<(?:p|li|td|h2|h3)[\s>])/i);
  return marquerBlocsExemple(segments).at(-1) === true;
};

const COUTS = tableau(
  ["Première année", "Années suivantes"],
  [
    ["Coût total", "16 500 €", "15 000 €"],
    ["Marge", "7 500 €", "9 000 €"],
  ],
);
const MARGES = tableau(
  ["Première année", "Années suivantes"],
  [
    ["Marge brute", "7 500 €", "9 000 €"],
    ["Marge nette", "3 200 €", "4 100 €"],
  ],
);
const IA = tableau(
  ["Sans l'IA", "Avec l'IA"],
  [
    ["Coût total", "18 000 €", "16 500 €"],
    ["Marge", "6 000 €", "7 500 €"],
  ],
);

describe("chaque montant à la ligne citée au plus près", () => {
  it.each([
    "La première année, le coût total est de 7 500 € et la marge de 16 500 €.",
    "La première année, la marge passe à 16 500 € une fois le coût total compté.",
  ])("refusé : %s", (phrase) => {
    expect(admise(COUTS, phrase)).toBe(false);
  });

  it("refusé : marge brute et marge nette permutées", () => {
    const phrase = "La première année, la marge brute est de 3 200 € et la marge nette de 7 500 €.";
    expect(admise(MARGES, phrase)).toBe(false);
  });

  it.each([
    [COUTS, "La première année, le coût total est de 16 500 € et la marge de 7 500 €."],
    [COUTS, "La première année, la marge passe à 7 500 € une fois le coût total compté."],
    [MARGES, "La première année, la marge brute est de 7 500 € et la marge nette de 3 200 €."],
  ])("admis : %s %s", (table, phrase) => {
    expect(admise(table, phrase)).toBe(true);
  });
});

describe("colonnes « sans l'IA » et « avec l'IA »", () => {
  it.each([
    "Dans cet exemple, la marge atteint 7 500 € avec l'IA.",
    "Sans l'IA, la marge est de 6 000 €.",
    "La marge passe de 6 000 € sans l'IA à 7 500 € avec l'IA.",
  ])("admis : %s", (phrase) => {
    expect(admise(IA, phrase)).toBe(true);
  });

  it.each([
    "Dans cet exemple, la marge atteint 9 000 € avec l'IA.",
    "Dans cet exemple, l'IA porte la marge à 7 500 €.",
    "Dans cet exemple, la marge atteint 7 500 € avec l'IA grâce à un logiciel.",
    "Dans cet exemple, l'IA fait gagner 1 500 € sur chaque lot.",
    "La marge atteint 7 500 € avec l'IA, et ce logiciel la porte à 7 500 € pour ces séries.",
  ])("refusé : %s", (phrase) => {
    expect(admise(IA, phrase)).toBe(false);
  });
});
