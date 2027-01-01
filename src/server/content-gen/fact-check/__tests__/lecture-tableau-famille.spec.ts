/**
 * Toute la famille des phrases qui lisent le tableau d'un exemple chiffré : les phrases sont
 * FABRIQUÉES depuis des tableaux réalistes. Les justes sont admises, les fausses refusées. Chiffres
 * inventés.
 */
import { describe, expect, it } from "vitest";
import { marquerBlocsExemple } from "../blocs-exemple";

interface Rang {
  readonly libelle: string;
  /** Libellé tel qu'une phrase peut le recopier : sans la parenthèse finale. */
  readonly cite?: string;
  readonly valeurs: ReadonlyArray<string>;
}
interface Cas {
  readonly nom: string;
  readonly hypotheses: string;
  readonly colonnes: ReadonlyArray<string>;
  readonly rangs: ReadonlyArray<Rang>;
}

const CAS: ReadonlyArray<Cas> = [
  {
    nom: "commandes : virgules, parenthèses, signe fois",
    hypotheses: "60 commandes sans l'IA, 66 avec, 1 500 € de marge par commande ; outil 3 600 €.",
    colonnes: ["Sans l'IA", "Avec l'IA"],
    rangs: [
      {
        libelle: "Marge sur commandes (commandes × 1 500 €)",
        cite: "Marge sur commandes",
        valeurs: ["90 000 €", "99 000 €"],
      },
      {
        libelle: "Résultat, première année (marge − outil − mise en place)",
        cite: "Résultat, première année",
        valeurs: ["90 000 €", "89 400 €"],
      },
      {
        libelle: "Résultat, années suivantes (marge − outil)",
        cite: "Résultat, années suivantes",
        valeurs: ["90 000 €", "95 400 €"],
      },
    ],
  },
  {
    nom: "devis : apostrophes, heures, pourcentages",
    hypotheses: "200 devis par an, 3 heures par devis, 45 € de l'heure, outil 2 400 €.",
    colonnes: ["Sans l'IA", "Avec l'IA"],
    rangs: [
      { libelle: "Heures de chiffrage", valeurs: ["600 heures", "250 heures"] },
      { libelle: "Taux d'erreur", valeurs: ["8 %", "3 %"] },
      {
        libelle: "Coût d'un devis (heures × 45 €)",
        cite: "Coût d'un devis",
        valeurs: ["27 000 €", "11 250 €"],
      },
      { libelle: "Coût de l'outil", valeurs: ["0 €", "2 400 €"] },
      { libelle: "Coût d'ensemble, erreurs comprises", valeurs: ["31 500 €", "15 900 €"] },
    ],
  },
  {
    nom: "trois colonnes",
    hypotheses: "24 lots, trois situations comparées, prix de vente 4 000 € le lot.",
    colonnes: ["Défaut qui revient", "Première année", "Années suivantes"],
    rangs: [
      { libelle: "Ventes de l'année", valeurs: ["96 000 €", "100 000 €", "104 000 €"] },
      {
        libelle: "Coûts, reprise comprise",
        valeurs: ["81 200 €", "79 300 €", "76 100 €"],
      },
      {
        libelle: "Marge (avant impôt)",
        cite: "Marge",
        valeurs: ["14 800 €", "20 700 €", "27 900 €"],
      },
    ],
  },
  {
    nom: "année 1 et années suivantes, montants négatifs",
    hypotheses: "Mise en place 18 000 €, outil 4 800 € par an, gain de temps posé à 12 000 €.",
    colonnes: ["Année 1", "Années suivantes"],
    rangs: [
      {
        libelle: "Dépense (outil + mise en place)",
        cite: "Dépense",
        valeurs: ["22 800 €", "4 800 €"],
      },
      { libelle: "Temps rendu, valorisé", valeurs: ["12 000 €", "13 500 €"] },
      { libelle: "Solde", valeurs: ["−10 800 €", "8 700 €"] },
    ],
  },
  {
    nom: "bon et mauvais cas, majuscules",
    hypotheses: "Atelier type : 500 pièces par mois, rebut de 4 % ou de 9 %, pièce à 12 €.",
    colonnes: ["Bon cas", "Mauvais cas"],
    rangs: [
      { libelle: "Pièces rebutées", valeurs: ["20 pièces", "45 pièces"] },
      { libelle: "Rebut, Matière et Usinage", valeurs: ["240 €", "540 €"] },
      {
        libelle: "Reste à Encaisser (TTC)",
        cite: "Reste à Encaisser",
        valeurs: ["5 760 €", "5 460 €"],
      },
    ],
  },
  {
    nom: "trois colonnes, libellés à parenthèses",
    hypotheses: "Association type : 1 200 adhésions, trois organisations comparées.",
    colonnes: ["Saisie à la main", "Tableur partagé", "Automatisation (option)"],
    rangs: [
      {
        libelle: "Charges de saisie (heures × 30 €)",
        cite: "Charges de saisie",
        valeurs: ["18 000 €", "12 600 €", "5 400 €"],
      },
      { libelle: "Relances, courrier et e-mail", valeurs: ["2 900 €", "2 100 €", "1 300 €"] },
      { libelle: "Total à financer", valeurs: ["20 900 €", "14 700 €", "9 500 €"] },
    ],
  },
  {
    nom: "une ligne d'un seul mot",
    hypotheses: "60 commandes, 1 500 € de marge par commande ; outil 3 600 € par an.",
    colonnes: ["Sans l'IA", "Avec l'IA"],
    rangs: [{ libelle: "Marge", valeurs: ["90 000 €", "99 000 €"] }],
  },
  {
    nom: "bon et mauvais cas, une seule ligne",
    hypotheses: "pièce à 12 €, rebut de 4 % ou de 9 %.",
    colonnes: ["Bon cas", "Mauvais cas"],
    rangs: [{ libelle: "Marge", valeurs: ["5 760 €", "5 460 €"] }],
  },
];

const html = (c: Cas) =>
  `<p>Hypothèses de calcul : ${c.hypotheses}</p><table><thead><tr><th>Poste</th>${c.colonnes
    .map((x) => `<th>${x}</th>`)
    .join("")}</tr></thead><tbody>${c.rangs
    .map((r) => `<tr>${[r.libelle, ...r.valeurs].map((x) => `<td>${x}</td>`).join("")}</tr>`)
    .join("")}</tbody></table>`;

const admise = (table: string, phrase: string): boolean =>
  marquerBlocsExemple(`${table}<p>${phrase}</p>`.split(/(?=<(?:p|li|td|h2|h3)[\s>])/i)).at(-1) ===
  true;

type Tournure = (l: string, c1: string, a: string, c2: string, b: string) => string;
const TOURNURES: ReadonlyArray<Tournure> = [
  (l, c1, a, c2, b) =>
    `Dans cet exemple, la ligne « ${l} » donne ${a} dans la colonne « ${c1} », contre ${b} dans la colonne « ${c2} ».`,
  (l, c1, a, c2, b) =>
    `Dans cet exemple, la ligne « ${l} » passe de ${b} dans la colonne « ${c2} » à ${a} dans la colonne « ${c1} ».`,
  (l, c1, a, c2, b) =>
    `Dans la colonne « ${c1} », la ligne « ${l} » atteint ${a} ; dans la colonne « ${c2} », ${b}.`,
  // La colonne après une virgule ou un deux-points.
  (l, c1, a, c2, b) =>
    `Dans cet exemple, la ligne « ${l} » donne ${a}, dans la colonne « ${c1} », contre ${b} dans la colonne « ${c2} ».`,
  (l, c1, a, c2, b) =>
    `Dans cet exemple, la ligne « ${l} » donne ${a}, dans la colonne « ${c1} », et ${b}, dans la colonne « ${c2} ».`,
  (l, c1, a, c2, b) =>
    `Dans cet exemple, la ligne « ${l} » donne ${a} : « ${c1} », contre ${b} : « ${c2} ».`,
  (l, c1, a, c2, b) =>
    `Dans cet exemple, la ligne « ${l} » atteint ${a}, « ${c1} », contre ${b} « ${c2} ».`,
  // La colonne ouvre la phrase.
  (l, c1, a, c2, b) => `« ${c1} » : la ligne « ${l} » atteint ${a} ; « ${c2} » : ${b}.`,
  (l, c1, a, c2, b) =>
    `Dans la colonne « ${c1} », la ligne « ${l} » donne ${a}, et dans la colonne « ${c2} », ${b}.`,
  (l, c1, a, c2, b) =>
    `Dans la colonne « ${c1} », la ligne « ${l} » donne ${a}, contre ${b} dans la colonne « ${c2} ».`,
  // Les ouvertures.
  ...["Concrètement, ", "Bilan : ", "Autrement dit, ", "Finalement, ", "Ainsi, "].map(
    (ouverture): Tournure =>
      (l, c1, a, c2, b) =>
        `${ouverture}la ligne « ${l} » donne ${a} dans la colonne « ${c1} », contre ${b} dans la colonne « ${c2} ».`,
  ),
];

/** Des précisions que ni la ligne ni les colonnes ne portent : la phrase ne se vérifie plus. */
const PRECISIONS: ReadonlyArray<readonly [string, RegExp]> = [
  ["par mois", /mois|mensu/i],
  ["HT", /\bht\b/i],
  ["après impôt", /impôt/i],
  ["chaque semaine", /semaine/i],
  ["après charges", /charges/i],
  ["dès la première année", /année/i],
  ["les années suivantes", /année/i],
];

const NOMS: ReadonlyArray<(p: string) => string> = [
  (p) => p.replace(/\.$/, " chez Durand."),
  (p) => p.replace(/\.$/, " pour la société Durand."),
  (p) => p.replace(/\.$/, " pour l'usine d'Arkéa."),
  (p) => p.replace(/\.$/, " (Durand)."),
  (p) => `Durand : ${p}`,
  (p) => `Durand, ${p}`,
  (p) => `Durand Usinage constate ceci : ${p}`,
  (p) => `Dans l'exemple de Durand, ${p}`,
];
const SOURCES: ReadonlyArray<(p: string) => string> = [
  (p) => `Selon une étude, ${p}`,
  (p) => p.replace(/\.$/, ", d'après l'INSEE."),
  (p) => p.replace(/\.$/, ", comme l'indique un cabinet."),
];
const PROMESSES: ReadonlyArray<(p: string) => string> = [
  (p) => p.replace(/\.$/, " : vous obtiendrez ce résultat."),
  (p) => p.replace(/\.$/, ", un résultat garanti."),
  (p) => p.replace(/\.$/, ", et votre entreprise fera de même."),
];

const euros = (v: string) => v.endsWith("€");
const absent = (v: string) =>
  `${(Number(v.replace(/[^\d]/g, "")) + 777).toLocaleString("fr-FR")} €`;

interface Essai {
  readonly phrase: string;
  readonly genre: string;
}

function fabriquer(c: Cas): { justes: string[]; fausses: Essai[] } {
  const justes: string[] = [];
  const fausses: Essai[] = [];
  const cellules = c.rangs.flatMap((r) => r.valeurs);
  for (const r of c.rangs) {
    if (!r.valeurs.every(euros)) continue;
    const libelles = [...new Set([r.cite ?? r.libelle, r.libelle])];
    for (let i = 0; i < c.colonnes.length; i++) {
      for (let j = 0; j < c.colonnes.length; j++) {
        if (i === j) continue;
        const [c1, c2, a, b] = [c.colonnes[i]!, c.colonnes[j]!, r.valeurs[i]!, r.valeurs[j]!];
        for (const l of libelles) {
          for (const t of TOURNURES) {
            const juste = t(l, c1, a, c2, b);
            justes.push(juste);
            /** Une variante qui redit les mêmes valeurs aux mêmes places est vraie : écartée. */
            const ajouter = (genre: string, x: string, y: string) => {
              if (x === a && y === b) return;
              fausses.push({ genre, phrase: t(l, c1, x, c2, y) });
            };
            for (const autre of c.rangs) {
              if (autre === r || !autre.valeurs.every(euros)) continue;
              ajouter("autre ligne", autre.valeurs[i]!, b);
              ajouter("autre ligne", a, autre.valeurs[j]!);
            }
            for (let k = 0; k < c.colonnes.length; k++) {
              ajouter("autre colonne", r.valeurs[k]!, b);
              ajouter("autre colonne", a, r.valeurs[k]!);
            }
            ajouter("colonnes inversées", b, a);
            for (const x of [absent(a), absent(b)]) expect(cellules).not.toContain(x);
            ajouter("montant absent", absent(a), b);
            ajouter("montant absent", a, absent(b));
            if (a.startsWith("−")) ajouter("signe retiré", a.slice(1), b);
            else if (a !== "0 €") ajouter("signe ajouté", `−${a}`, b);
            const habiller = (genre: string, liste: typeof NOMS) => {
              for (const f of liste) fausses.push({ genre, phrase: f(juste) });
            };
            habiller("nom d'entreprise", NOMS);
            habiller("source", SOURCES);
            habiller("promesse", PROMESSES);
            for (const [precision, portee] of PRECISIONS) {
              if (portee.test([r.libelle, ...c.colonnes].join(" "))) continue;
              const phrase = juste.replace(/\.$/, `, ${precision}.`);
              fausses.push({ genre: "précision contraire", phrase });
            }
            // Une autre ligne évoquée sans montant : un mot qui n'est qu'à elle.
            const connus = [r.libelle, ...c.colonnes].join(" ").toLowerCase();
            for (const autre of c.rangs) {
              if (autre === r) continue;
              const propre = autre.libelle
                .toLowerCase()
                .split(/[^\p{L}]+/u)
                .find((m) => m.length >= 5 && !connus.includes(m.replace(/[sx]$/, "")));
              if (propre === undefined) continue;
              const phrase = juste.replace(/\.$/, `, ${propre} à part.`);
              fausses.push({ genre: "autre ligne évoquée", phrase });
            }
            // Une autre ligne glissée sans son libellé : un montant que la ligne citée n'a pas.
            for (const autre of c.rangs) {
              const v = autre.valeurs[i]!;
              if (autre === r || !euros(v) || r.valeurs.includes(v)) continue;
              fausses.push({
                genre: "deux lignes mêlées",
                phrase: juste.replace(/\.$/, `, après un autre poste à ${v}.`),
              });
            }
          }
        }
      }
    }
  }
  return { justes, fausses };
}

describe.each(CAS)("$nom", (c) => {
  const table = html(c);
  const { justes, fausses } = fabriquer(c);

  it("toutes les phrases justes sont admises", () => {
    expect(justes.length).toBeGreaterThan(0);
    expect(justes.filter((p) => !admise(table, p))).toEqual([]);
  });

  it("toutes les phrases fausses sont refusées", () => {
    expect(fausses.length).toBeGreaterThan(justes.length);
    expect(fausses.filter((f) => admise(table, f.phrase))).toEqual([]);
  });
});

describe("restent refusés", () => {
  const commandes = html(CAS[0]!);
  const signalee =
    "Dans cet exemple, la ligne « Résultat, années suivantes » donne 95 400 € dans la colonne « avec l'IA », contre 90 000 € dans la colonne « sans l'IA ».";

  it("la phrase signalée est admise", () => {
    expect(admise(commandes, signalee)).toBe(true);
  });

  it("suivie d'une autre ligne non nommée en entier", () => {
    const melee = signalee.replace(/\.$/, ", après une première année à 89 400 €.");
    expect(admise(commandes, melee)).toBe(false);
  });

  const communs = html({
    nom: "",
    hypotheses: "mise en place 5 000 €.",
    colonnes: ["Sans l'IA", "Avec l'IA"],
    rangs: [
      { libelle: "Résultat (année 1)", valeurs: ["40 000 €", "38 000 €"] },
      { libelle: "Résultat (années suivantes)", valeurs: ["40 000 €", "43 000 €"] },
    ],
  });
  it.each([
    "Dans cet exemple, la ligne « Résultat » donne 43 000 € dans la colonne « avec l'IA ».",
    "Dans cet exemple, la ligne « Résultat » donne 38 000 € dans la colonne « avec l'IA ».",
  ])("libellé raccourci commun à deux lignes : %s", (phrase) => {
    expect(admise(communs, phrase)).toBe(false);
  });

  it.each([
    "Dans cet exemple, la ligne « Résultat des années suivantes » donne 95 400 € dans la colonne « avec l'IA ».",
    "Dans cet exemple, la ligne « Résultat, toutes les années suivantes » donne 95 400 € dans la colonne « avec l'IA ».",
  ])("un autre mot dans le libellé : %s", (phrase) => {
    expect(admise(commandes, phrase)).toBe(false);
  });
});

/**
 * Limites ASSUMÉES : ces phrases sont justes mais restent refusées, parce que le libellé porte un mot
 * qu'un autre contrôle refuse partout (résultat, source, client,
 * outil, offre). Le libellé n'y est pas ignoré.
 */
describe("justes mais encore refusées", () => {
  it.each([
    "Chiffre d'affaires",
    "Coût d'étude",
    "Marge par client",
    "Coût estimé",
    "Coût du logiciel",
    "Coût de la formation",
  ])("%s", (l) => {
    const table = html({
      nom: "",
      hypotheses: "prix de vente 4 000 € le lot.",
      colonnes: ["Sans l'IA", "Avec l'IA"],
      rangs: [{ libelle: l, valeurs: ["96 000 €", "100 000 €"] }],
    });
    const phrase = `Dans cet exemple, la ligne « ${l} » donne 100 000 € dans la colonne « Avec l'IA ».`;
    expect(admise(table, phrase)).toBe(false);
  });
});

/** Le volume essayé : un changement des tableaux ou des tournures le fait bouger. */
it("nombre de phrases essayées", () => {
  const tout = CAS.map(fabriquer);
  const n = (f: (x: ReturnType<typeof fabriquer>) => unknown[]) =>
    tout.reduce((s, x) => s + f(x).length, 0);
  expect([n((x) => x.justes), n((x) => x.fausses)]).toEqual([1290, 43935]);
});

it("une colonne d'un seul mot, raccourcie, ne couvre pas un résultat prêté à l'outil", () => {
  const phrase =
    "Dans cet exemple, la ligne « Total à financer » atteint 9 500 € parce que l'automatisation l'allège.";
  expect(admise(html(CAS[5]!), phrase)).toBe(false);
});

/** La colonne d'un montant et son signe. */
describe("colonne et signe", () => {
  const solde = html(CAS[3]!);
  it.each([
    ["Dans cet exemple, la ligne « Solde » donne −10 800 € dans la colonne « Année 1 ».", true],
    ["Dans cet exemple, la ligne « Solde » donne − 10 800 € dans la colonne « Année 1 ».", true],
    ["Dans cet exemple, la ligne « Solde » donne 10 800 € dans la colonne « Année 1 ».", false],
    [
      "Dans cet exemple, la ligne « Solde » donne − 8 700 € dans la colonne « Années suivantes ».",
      false,
    ],
  ])("%s", (phrase, attendu) => {
    expect(admise(solde, phrase as string)).toBe(attendu);
  });
});
