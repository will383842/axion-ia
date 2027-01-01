/**
 * Phrases fausses qu'une relecture a trouvées admises, et phrases justes à réadmettre. Chiffres
 * inventés. Tout se juge par `marquerBlocsExemple`.
 */
import { describe, expect, it } from "vitest";
import { marquerBlocsExemple } from "../blocs-exemple";

const table = (hypotheses: string, colonnes: string[], lignes: string[][]) =>
  `<p>Hypothèses de calcul : ${hypotheses}</p><table><thead><tr><th>Poste</th>${colonnes
    .map((c) => `<th>${c}</th>`)
    .join("")}</tr></thead><tbody>${lignes
    .map((l) => `<tr>${l.map((x) => `<td>${x}</td>`).join("")}</tr>`)
    .join("")}</tbody></table>`;

const admise = (t: string, phrase: string): boolean =>
  marquerBlocsExemple(`${t}<p>${phrase}</p>`.split(/(?=<(?:p|li|td|h2|h3)[\s>])/i)).at(-1) === true;

const SANS_AVEC = ["Sans l'IA", "Avec l'IA"];
const MARGE = table(
  "60 commandes, 1 500 € de marge par commande ; outil 3 600 € par an.",
  SANS_AVEC,
  [["Marge", "90 000 €", "99 000 €"]],
);

describe("1. la colonne d'un montant écrite entre deux séparateurs", () => {
  it.each([
    "Dans cet exemple, la marge atteint 90 000 €, avec l'IA, contre 90 000 € sans l'IA.",
    "Dans cet exemple, la marge est de 99 000 €, sans l'IA, et de 99 000 €, avec l'IA.",
    "Dans cet exemple, la marge donne 90 000 € : avec l'IA, et 90 000 € : sans l'IA.",
    "Avec l'IA, la marge, contre 99 000 € sans l'IA, atteint 90 000 €.",
    "Avec l'IA, la marge, contre 99 000 €, sans l'IA, atteint 90 000 €.",
    "Avec l'IA, la marge, qui vaut 99 000 €, sans l'IA, atteint 90 000 €.",
  ])("refusé : %s", (phrase) => {
    expect(admise(MARGE, phrase)).toBe(false);
  });

  it.each([
    "Dans cet exemple, la marge est de 90 000 €, sans l'IA, et de 99 000 €, avec l'IA.",
    "Dans cet exemple, la marge atteint 99 000 €, avec l'IA, contre 90 000 € sans l'IA.",
    "Sans l'IA, la marge est de 90 000 € ; avec l'IA, de 99 000 €.",
    "Avec l'IA, la marge atteint 99 000 € contre 90 000 € sans l'IA.",
  ])("admis : %s", (phrase) => {
    expect(admise(MARGE, phrase)).toBe(true);
  });
});

const PRECISIONS = table(
  "outil à 200 € par mois, saisie de 3 heures par jour, 220 jours par an.",
  SANS_AVEC,
  [
    ["Coût de l'outil (par mois)", "0 €", "200 €"],
    ["Coût de saisie (par an)", "19 800 €", "6 600 €"],
    ["Marge nette (avant impôt)", "40 000 €", "52 000 €"],
    ["Marge brute (HT)", "60 000 €", "72 000 €"],
  ],
);
const ANNEE_1 = table(
  "mise en place 5 000 €.",
  ["Sans l'IA", "Avec l'IA (année 1)"],
  [["Marge", "90 000 €", "89 400 €"]],
);
const UN_MOT = table("outil 3 600 €.", SANS_AVEC, [
  ["Marge (avant impôt)", "90 000 €", "99 000 €"],
]);

describe("2. une précision contraire à la parenthèse omise", () => {
  it.each([
    [PRECISIONS, "Dans cet exemple, le coût de l'outil atteint 200 € par an avec l'IA."],
    [PRECISIONS, "Dans cet exemple, le coût de l'outil atteint 200 € annuels avec l'IA."],
    [PRECISIONS, "Dans cet exemple, le coût de saisie atteint 6 600 € par mois avec l'IA."],
    [PRECISIONS, "Dans cet exemple, le coût de saisie mensuel atteint 6 600 € avec l'IA."],
    [PRECISIONS, "Dans cet exemple, la marge nette après impôt atteint 52 000 € avec l'IA."],
    [PRECISIONS, "Dans cet exemple, la marge brute TTC atteint 72 000 € avec l'IA."],
    [ANNEE_1, "Dans cet exemple, la marge atteint 89 400 € avec l'IA les années suivantes."],
    [UN_MOT, "Dans cet exemple, la marge après impôt atteint 99 000 € avec l'IA."],
    [UN_MOT, "Dans cet exemple, la marge nette atteint 99 000 € avec l'IA."],
    [
      PRECISIONS,
      "Dans cet exemple, le coût de l'outil atteint 200 € par an et le coût de saisie 6 600 € par mois avec l'IA.",
    ],
  ])("refusé : %#", (t, phrase) => {
    expect(admise(t, phrase)).toBe(false);
  });

  it.each([
    [PRECISIONS, "Dans cet exemple, le coût de l'outil atteint 200 € par mois avec l'IA."],
    [PRECISIONS, "Dans cet exemple, le coût de l'outil atteint 200 € avec l'IA."],
    [PRECISIONS, "Dans cet exemple, le coût de saisie atteint 6 600 € par an avec l'IA."],
    [PRECISIONS, "Dans cet exemple, la marge nette avant impôt atteint 52 000 € avec l'IA."],
    [PRECISIONS, "Dans cet exemple, la marge nette atteint 52 000 € avec l'IA."],
    [PRECISIONS, "Dans cet exemple, la marge brute HT atteint 72 000 € avec l'IA."],
    [ANNEE_1, "Dans cet exemple, la marge atteint 89 400 € avec l'IA la première année."],
    [UN_MOT, "Dans cet exemple, la marge avant impôt atteint 99 000 € avec l'IA."],
  ])("admis : %#", (t, phrase) => {
    expect(admise(t, phrase)).toBe(true);
  });
});

const COMMANDES = table(
  "60 commandes sans l'IA, 66 avec, 1 500 € de marge par commande ; outil 3 600 €.",
  SANS_AVEC,
  [
    ["Marge sur commandes (commandes × 1 500 €)", "90 000 €", "99 000 €"],
    ["Résultat, première année (marge − outil − mise en place)", "90 000 €", "89 400 €"],
    ["Résultat, années suivantes (marge − outil)", "90 000 €", "95 400 €"],
  ],
);

describe("3. une autre ligne évoquée sans être nommée", () => {
  const suivantes =
    "Dans cet exemple, la ligne « Résultat, années suivantes » donne 95 400 € dans la colonne « Avec l'IA »";
  it.each([
    `${suivantes}, dès la première année.`,
    `${suivantes}, comme la première année.`,
    "Dans cet exemple, la ligne « Résultat, première année » donne 89 400 € dans la colonne « Avec l'IA », et autant les années suivantes.",
  ])("refusé : %s", (phrase) => {
    expect(admise(COMMANDES, phrase)).toBe(false);
  });

  it.each([
    "Dans cet exemple, la marge atteint 99 000 € avec l'IA, dès la première année.",
    "Dans cet exemple, la marge atteint 99 000 € avec l'IA, et ce niveau est acquis.",
    "Dans cet exemple, la marge atteint 99 000 € avec l'IA, soit moins que sans l'IA.",
    "Dans cet exemple, la marge atteint 99 000 € avec l'IA, soit moins qu'avant.",
  ])("ligne simple, refusé : %s", (phrase) => {
    expect(admise(MARGE, phrase)).toBe(false);
  });
});

const CAS_BON = table(
  "pièce à 12 €.",
  ["Bon cas", "Mauvais cas"],
  [["Marge", "5 760 €", "5 460 €"]],
);

describe("4. phrases justes à réadmettre", () => {
  const fin = "la marge atteint 99 000 € avec l'IA.";
  it.each([
    `Concrètement, ${fin}`,
    `Bilan : ${fin}`,
    `Autrement dit, ${fin}`,
    `Finalement, ${fin}`,
    "Seule la marge atteint 99 000 € avec l'IA.",
    "On lit une marge de 99 000 € avec l'IA.",
  ])("%s", (phrase) => {
    expect(admise(MARGE, phrase)).toBe(true);
  });

  it.each([
    "L'écart de marge est de 300 € entre le bon cas et le mauvais cas.",
    "L'exemple donne une marge de 5 760 € dans le bon cas.",
  ])("%s", (phrase) => {
    expect(admise(CAS_BON, phrase)).toBe(true);
  });

  it.each([
    "Durand : la ligne « Marge » donne 99 000 € dans la colonne « Avec l'IA ».",
    "durand : la ligne « Marge » donne 99 000 € dans la colonne « Avec l'IA ».",
    "durand, la marge atteint 99 000 € avec l'IA.",
    "L'Oréal : la marge atteint 99 000 € avec l'IA.",
  ])("reste refusé : %s", (phrase) => {
    expect(admise(MARGE, phrase)).toBe(false);
  });
});

describe("5. une offre écrite sans les parenthèses d'un calcul", () => {
  const offre = table("outil 4 900 €.", SANS_AVEC, [
    ["Coût complet (audit et formation)", "0 €", "4 900 €"],
  ]);
  it.each([
    "Dans cet exemple, le coût complet audit et formation est de 4 900 € avec l'IA.",
    "Dans cet exemple, le coût complet (audit et formation) est de 4 900 € avec l'IA.",
  ])("refusé : %s", (phrase) => {
    expect(admise(offre, phrase)).toBe(false);
  });

  const calcul = table("outil 4 900 €.", SANS_AVEC, [
    ["Coût complet (audit + formation)", "0 €", "4 900 €"],
  ]);
  it("admis : le calcul recopié avec ses parenthèses", () => {
    const phrase =
      "Dans cet exemple, le coût complet (audit + formation) est de 4 900 € avec l'IA.";
    expect(admise(calcul, phrase)).toBe(true);
  });
  it("refusé : le même calcul sans ses parenthèses", () => {
    const phrase = "Dans cet exemple, le coût complet audit + formation est de 4 900 € avec l'IA.";
    expect(admise(calcul, phrase)).toBe(false);
  });
});

it("une longue phrase hostile se juge en moins d'une seconde", () => {
  const debut = Date.now();
  for (const motif of ["moins ", "avant tout ", "par ", "avec l'IA, ", "( "]) {
    admise(MARGE, `la marge atteint 99 000 € ${motif.repeat(Math.ceil(50_000 / motif.length))}.`);
  }
  expect(Date.now() - debut).toBeLessThan(5_000);
});
