/**
 * La phrase stricte qui relit une ligne d'un tableau d'exemple chiffré : liste de mots PERMIS. Les
 * phrases sont FABRIQUÉES depuis les tableaux, qui donnent la vérité. Chiffres inventés.
 */
import { describe, expect, it } from "vitest";
import { marquerBlocsExemple } from "../blocs-exemple";
import { estPhraseStricte } from "../phrase-stricte-tableau";
import verdictsDeMain from "./verdicts-main-blocs-exemple.json";

const table = (hypotheses: string, colonnes: readonly string[], lignes: string[][]) =>
  `<p>Hypothèses de calcul : ${hypotheses}</p><table><thead><tr><th>Poste</th>${colonnes
    .map((c) => `<th>${c}</th>`)
    .join("")}</tr></thead><tbody>${lignes
    .map((l) => `<tr>${l.map((x) => `<td>${x}</td>`).join("")}</tr>`)
    .join("")}</tbody></table>`;

const admise = (t: string, phrase: string): boolean =>
  marquerBlocsExemple(`${t}<p>${phrase}</p>`.split(/(?=<(?:p|li|td|h2|h3)[\s>])/i)).at(-1) === true;

interface Cas {
  readonly nom: string;
  readonly colonnes: readonly string[];
  readonly lignes: ReadonlyArray<readonly string[]>;
}

const CAS: readonly Cas[] = [
  {
    nom: "virgules et parenthèses",
    colonnes: ["Sans l'IA", "Avec l'IA"],
    lignes: [
      ["Résultat, première année (marge − outil − mise en place)", "90 000 €", "89 400 €"],
      ["Résultat, années suivantes (marge − outil)", "90 000 €", "95 400 €"],
    ],
  },
  {
    nom: "apostrophes, heures, pourcentages",
    colonnes: ["Aujourd'hui", "Avec l'outil"],
    lignes: [
      ["Heures de chiffrage", "600 heures", "250 heures"],
      ["Taux d'erreur", "8 %", "3 %"],
      ["Coût d'un devis (heures × 45 €)", "27 000 €", "11 250 €"],
    ],
  },
  {
    nom: "majuscules",
    colonnes: ["Bon Cas", "Mauvais Cas"],
    lignes: [
      ["Rebut, Matière et Usinage", "240 €", "540 €"],
      ["Reste à Encaisser (TTC)", "5 760 €", "5 460 €"],
    ],
  },
  {
    nom: "trois colonnes",
    colonnes: ["Défaut qui revient", "Première année", "Années suivantes"],
    lignes: [
      ["Ventes de l'année", "96 000 €", "100 000 €", "104 000 €"],
      ["Marge (avant impôt)", "14 800 €", "20 700 €", "27 900 €"],
    ],
  },
  {
    nom: "montants négatifs",
    colonnes: ["Année 1", "Années suivantes"],
    lignes: [
      ["Solde", "−10 800 €", "8 700 €"],
      ["Écart de trésorerie", "-2 500 €", "−300 €"],
    ],
  },
  {
    nom: "deux cellules égales",
    colonnes: ["Saisie à la main", "Tableur partagé", "Automatisation (option)"],
    lignes: [
      ["Relances, courrier et e-mail", "2 900 €", "2 900 €", "1 300 €"],
      ["Total à financer", "20 900 €", "20 900 €", "20 900 €"],
    ],
  },
  {
    nom: "une ligne d'un mot, virgules décimales",
    colonnes: ["Sans l'IA", "Avec l'IA"],
    lignes: [
      ["Marge", "9,5 %", "12,25 %"],
      ["Pièces rebutées", "45 pièces", "20 pièces"],
    ],
  },
  {
    nom: "libellés à parenthèses partagées",
    colonnes: ["Petit lot (10 pièces)", "Grand lot (500 pièces)"],
    lignes: [
      ["Coût (matière)", "120 €", "4 100 €"],
      ["Coût (réglage)", "300 €", "310 €"],
    ],
  },
];

const VERBES = ["donne", "affiche", "indique"];
const PREFIXES = ["Dans cet exemple, la", "La"];

const court = (l: string) => l.replace(/ \([^()]*\)$/, "");
/** Le libellé entier, et son raccourci quand il n'appartient qu'à lui. */
const noms = (libelle: string, tous: readonly string[]): string[] =>
  court(libelle) !== libelle && tous.filter((t) => court(t) === court(libelle)).length === 1
    ? [libelle, court(libelle)]
    : [libelle];

interface Dit {
  readonly ligne: string;
  readonly colonne: string;
  readonly montant: string;
  readonly contre?: { readonly montant: string; readonly colonne: string } | undefined;
  readonly verbe: string;
  readonly prefixe: string;
}

const suite = (d: Dit) =>
  d.contre ? `, contre ${d.contre.montant} dans la colonne « ${d.contre.colonne} »` : "";
const formeA = (d: Dit) =>
  `${d.prefixe} ligne « ${d.ligne} » ${d.verbe} ${d.montant} dans la colonne « ${d.colonne} »${suite(d)}.`;
const formeB = (d: Dit) =>
  `${d.prefixe === "La" ? "Dans" : "Dans cet exemple, dans"} la colonne « ${d.colonne} », la ligne « ${d.ligne} » ${d.verbe} ${d.montant}${suite(d)}.`;

/** Toutes les phrases justes d'un tableau. */
function justes(cas: Cas): Dit[] {
  const libelles = cas.lignes.map((l) => l[0]!);
  const sortie: Dit[] = [];
  let n = 0;
  for (const ligne of cas.lignes) {
    cas.colonnes.forEach((colonne, i) => {
      for (const autre of [-1, ...cas.colonnes.keys()]) {
        if (autre === i) continue;
        for (const nomLigne of noms(ligne[0]!, libelles)) {
          for (const nomColonne of noms(colonne, cas.colonnes)) {
            n += 1;
            sortie.push({
              ligne: nomLigne,
              colonne: nomColonne,
              montant: ligne[i + 1]!,
              contre:
                autre < 0
                  ? undefined
                  : { montant: ligne[autre + 1]!, colonne: cas.colonnes[autre]! },
              verbe: VERBES[n % VERBES.length]!,
              prefixe: PREFIXES[n % PREFIXES.length]!,
            });
          }
        }
      }
    });
  }
  return sortie;
}

/** Les phrases fausses tirées d'une juste : la vérité vient des cellules du tableau. */
function fausses(cas: Cas, d: Dit): string[] {
  const ligne = cas.lignes.find((l) => l[0] === d.ligne || court(l[0]!) === d.ligne)!;
  const i = cas.colonnes.findIndex((c) => c === d.colonne || court(c) === d.colonne);
  const dits = (m: string) => m.replace("−", "-");
  const vraie = dits(ligne[i + 1]!);
  const faux: Dit[] = [];
  // Autre cellule du tableau.
  for (const m of cas.lignes.flatMap((l) => l.slice(1))) {
    if (dits(m) !== vraie) faux.push({ ...d, montant: m });
  }
  // Montant absent, unité changée, signe changé.
  const chiffre = /^([−-]?)(\d[\d ]*(?:,\d+)?) (.*)$/u.exec(ligne[i + 1]!)!;
  const [, signe, nombre, unite] = chiffre;
  faux.push({ ...d, montant: `${signe}7 777 ${unite}` });
  for (const u of ["€", "k€", "%", "heures", "pièces", "€ HT", ""]) {
    if (u !== unite) faux.push({ ...d, montant: `${signe}${nombre} ${u}`.trim() });
  }
  faux.push({ ...d, montant: signe ? `${nombre} ${unite}` : `−${nombre} ${unite}` });
  // Colonnes inversées, même colonne deux fois.
  if (d.contre) {
    const autre = dits(d.contre.montant);
    if (autre !== vraie) {
      faux.push({ ...d, montant: d.contre.montant, contre: { ...d.contre, montant: d.montant } });
    }
    faux.push({ ...d, contre: { montant: d.montant, colonne: d.colonne } });
  }
  return faux.flatMap((f) => [formeA(f), formeB(f)]);
}

const AJOUTS = [
  "hors outil",
  "par an",
  "par mois",
  "par jour",
  "par semaine",
  "TTC",
  "HT",
  "TVA comprise",
  "au total",
  "en tout",
  "dès la première année",
  "les années suivantes",
  "soit un écart de 6 900 €",
  "selon une étude",
  "chez Renault",
  "comme vous",
  "acquis",
  "garanti",
  "environ",
  "au moins",
  "au plus",
  "presque",
  "seulement",
  "toujours",
  "net",
  "brut",
  "après impôt",
  "avant impôt",
  "de plus",
  "de moins",
  "grâce à l'IA",
  "en moyenne",
  "à coup sûr",
  "mensuels",
  "ne",
  "pas",
  "non",
  "et plus",
  "cumulés",
  "chaque mois",
];

/** Un ajout à chaque position : devant chaque mot, devant le point et après lui. */
function allongees(phrase: string, ajouts: readonly string[]): string[] {
  const mots = phrase.slice(0, -1).split(" ");
  return ajouts.flatMap((a) => [
    ...Array.from(
      { length: mots.length + 1 },
      (_, i) => `${[...mots.slice(0, i), a, ...mots.slice(i)].join(" ")}.`,
    ),
    `${phrase} ${a}`,
  ]);
}

describe.each(CAS)("tableau : $nom", (cas) => {
  const t = table(
    "chiffres posés pour l'exemple.",
    cas.colonnes,
    cas.lignes.map((l) => [...l]),
  );
  const vraies = justes(cas);

  it("toutes les formes A et B justes sont admises", () => {
    const refusees = vraies
      .flatMap((d) => [formeA(d), formeB(d)])
      .filter((p) => !estPhraseStricte(`<p>${p}</p>`, t) || !admise(t, p));
    expect(refusees).toEqual([]);
  });

  it("autre cellule, colonnes inversées, montant absent, unité changée : refusés", () => {
    const admises = vraies.flatMap((d) => fausses(cas, d)).filter((p) => admise(t, p));
    expect(admises).toEqual([]);
  });

  it("aucun mot ajouté, à aucune position", () => {
    const admises: string[] = [];
    const choisies = [vraies[0]!, vraies.find((d) => d.contre)!, vraies.at(-1)!];
    for (const d of choisies) {
      for (const p of [formeA(d), formeB(d)]) {
        admises.push(...allongees(p, AJOUTS).filter((f) => admise(t, f)));
        admises.push(...allongees(p, ["hors outil, par an et TTC"]).filter((f) => admise(t, f)));
      }
    }
    expect(admises).toEqual([]);
  });
});

const TABLE_ORIGINE = table(
  "outil 3 600 € par an.",
  ["Sans l'IA", "Avec l'IA"],
  [["Résultat, années suivantes (marge − outil)", "90 000 €", "95 400 €"]],
);
const ORIGINE =
  "Dans cet exemple, la ligne « Résultat, années suivantes » donne 95 400 € dans la colonne « avec l'IA », contre 90 000 € dans la colonne « sans l'IA ».";

describe("le cas d'origine", () => {
  it("admis", () => {
    expect(admise(TABLE_ORIGINE, ORIGINE)).toBe(true);
  });
  it("admis avec guillemets droits, apostrophe courbe et espaces insécables", () => {
    const phrase = ORIGINE.replace(/« ([^»]+) »/g, '"$1"')
      .replace(/'/g, "’")
      .replace(/(\d) /g, "$1\u202f")
      .replace(/ €/g, "&nbsp;€");
    expect(admise(TABLE_ORIGINE, phrase)).toBe(true);
  });
  it.each([
    `${ORIGINE.slice(0, -1)}, après une première année à 89 400 €.`,
    `${ORIGINE} Soit mieux.`,
    `${ORIGINE.slice(0, -1)} < hors outil >.`,
  ])("refusé : %s", (phrase) => {
    expect(admise(TABLE_ORIGINE, phrase)).toBe(false);
  });
});

const LIBELLES_CA: Cas = {
  nom: "chiffre d'affaires en libellé de ligne",
  colonnes: ["Sans l'IA", "Avec l'IA"],
  lignes: [
    ["Chiffre d'affaires", "90 000 €", "99 000 €"],
    ["Chiffre d'affaires annuel (HT)", "91 000 €", "98 000 €"],
    ["Chiffre D’Affaires mensuel", "7 500 €", "8 250 €"],
    ["Chiffre d'affaires, première année", "92 000 €", "97 000 €"],
    ["Chiffre d'affaires, années suivantes (ventes × prix)", "93 000 €", "96 000 €"],
  ],
};

describe("« Chiffre d'affaires » nomme la ligne citée par la phrase stricte", () => {
  const cas = LIBELLES_CA;
  const t = table(
    "chiffres posés pour l'exemple.",
    cas.colonnes,
    cas.lignes.map((l) => [...l]),
  );
  const vraies = justes(cas);

  it("formes A et B justes, avec et sans « contre » : admises", () => {
    expect(vraies.some((d) => d.contre) && vraies.some((d) => !d.contre)).toBe(true);
    const refusees = vraies.flatMap((d) => [formeA(d), formeB(d)]).filter((p) => !admise(t, p));
    expect(refusees).toEqual([]);
  });

  it("mauvaise case, colonnes inversées : refusées", () => {
    expect(vraies.flatMap((d) => fausses(cas, d)).filter((p) => admise(t, p))).toEqual([]);
  });

  it("mot ajouté à chaque position, promesse : refusés", () => {
    const ajouts = [
      ...AJOUTS,
      "garanti",
      "de nos clients",
      "et votre chiffre d'affaires va augmenter",
    ];
    const admises = vraies.flatMap((d) =>
      [formeA(d), formeB(d)].flatMap((p) => allongees(p, ajouts).filter((f) => admise(t, f))),
    );
    expect(admises).toEqual([]);
  });

  it.each([
    "Votre chiffre d'affaires va augmenter.",
    "Le chiffre d'affaires atteint 99 000 € avec l'IA.",
    "Dans cet exemple, le chiffre d'affaires atteint 99 000 € avec l'IA.",
  ])("phrase libre, refusée comme avant : %s", (phrase) => {
    expect(admise(t, phrase)).toBe(false);
  });

  it.each(["Chiffre d'affaires", "Chiffre d'affaires annuel"])(
    "colonne « %s » à la place de la ligne : refusée",
    (libelle) => {
      const colonne = table("outil 100 €.", ["Avant", libelle], [["Marge", "100 €", "200 €"]]);
      for (const phrase of [
        `La ligne « Marge » donne 200 € dans la colonne « ${libelle} ».`,
        `Dans la colonne « ${libelle} », la ligne « Marge » donne 200 €.`,
      ]) {
        expect(estPhraseStricte(phrase, colonne)).toBe(true);
        expect(admise(colonne, phrase)).toBe(false);
      }
    },
  );
});

describe("les gardes restent", () => {
  it.each([
    "Chiffre d'affaires garanti",
    "Chiffre d'affaires de nos clients",
    "Chiffre d'affaires annuel garanti",
    "Chiffre d'affaires annuel, première année",
    "Chiffre d'affaires (garanti)",
    "Hausse du chiffre d'affaires",
    "Rentabilité",
    "Marge d'après l'étude",
    "Marge par client",
    "Coût financé par l'OPCO",
    "Prix Axion",
  ])("libellé refusé : %s", (libelle) => {
    const t = table("outil 100 €.", ["Avant", "Après"], [[libelle, "100 €", "200 €"]]);
    const phrase = `La ligne « ${libelle} » donne 200 € dans la colonne « Après ».`;
    expect(estPhraseStricte(phrase, t)).toBe(true);
    expect(admise(t, phrase)).toBe(false);
  });

  const t = table("outil 100 €.", ["Avant", "Après"], [["Marge", "100 €", "200 €"]]);
  const phrase = "La ligne « Marge » indique 200 € dans la colonne « Après ».";
  it("lien externe et éditeur nommé", () => {
    expect(admise(t, phrase)).toBe(true);
    expect(admise(t, `<a href="https://exemple.fr">${phrase}</a>`)).toBe(false);
    const segments = `${t}<p>${phrase}</p>`.split(/(?=<(?:p|td)[\s>])/i);
    expect(marquerBlocsExemple(segments, ["Marge"]).at(-1)).toBe(false);
  });
});

// Les phrases fausses d'une relecture antérieure que `main` refusait : elles restent refusées.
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

describe("2. une précision contraire à la parenthèse omise", () => {
  it.each([
    [PRECISIONS, "Dans cet exemple, le coût de l'outil atteint 200 € par an avec l'IA."],
    [PRECISIONS, "Dans cet exemple, le coût de l'outil atteint 200 € annuels avec l'IA."],
    [PRECISIONS, "Dans cet exemple, le coût de saisie atteint 6 600 € par mois avec l'IA."],
    [PRECISIONS, "Dans cet exemple, le coût de saisie mensuel atteint 6 600 € avec l'IA."],
    [PRECISIONS, "Dans cet exemple, la marge nette après impôt atteint 52 000 € avec l'IA."],
    [PRECISIONS, "Dans cet exemple, la marge brute TTC atteint 72 000 € avec l'IA."],
    [ANNEE_1, "Dans cet exemple, la marge atteint 89 400 € avec l'IA les années suivantes."],
    [
      PRECISIONS,
      "Dans cet exemple, le coût de l'outil atteint 200 € par an et le coût de saisie 6 600 € par mois avec l'IA.",
    ],
  ])("refusé : %#", (t, phrase) => {
    expect(admise(t, phrase)).toBe(false);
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
});

describe("4. un nom en tête de phrase", () => {
  it.each([
    "Durand : la ligne « Marge » donne 99 000 € dans la colonne « Avec l'IA ».",
    "durand : la ligne « Marge » donne 99 000 € dans la colonne « Avec l'IA ».",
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
  it("refusé : le même calcul sans ses parenthèses", () => {
    const phrase = "Dans cet exemple, le coût complet audit + formation est de 4 900 € avec l'IA.";
    expect(admise(calcul, phrase)).toBe(false);
  });
});

it("50 000 signes hostiles se jugent en moins d'une seconde", () => {
  const motifs = [
    "la ligne « ",
    '" ',
    "<a",
    "<table ",
    "<tr ",
    "<td ",
    "( ",
    "1 ",
    "» ",
    " \u00a0",
  ];
  const debut = Date.now();
  for (const motif of motifs) {
    const long = motif.repeat(Math.ceil(50_000 / motif.length));
    const t = `<table><tr><th>P</th><th>${long}</th></tr><tr><td>(${long}</td><td>1 ${long}x</td></tr></table>`;
    estPhraseStricte(long, t);
    estPhraseStricte("La ligne « x » donne 1 € dans la colonne « y ».", `<table>${long}</table>`);
    estPhraseStricte("La ligne « x » donne 1 € dans la colonne « y ».", t);
  }
  expect(Date.now() - debut).toBeLessThan(1_000);
});

/*
 * Non-régression : les exemples à tableau des essais de fact-check de `main`, avec le verdict que
 * `main` rendait (relevé en exécutant son `blocs-exemple.ts`). Seul écart permis : de refusé à admis
 * par une phrase stricte. Sans tableau, le paragraphe n'est jamais examiné.
 */
describe("verdicts de main", () => {
  it.each(verdictsDeMain.map((v, i) => [i, v] as const))("exemple %i", (_, v) => {
    const rendu = marquerBlocsExemple(v.segments, v.editeurs);
    const ecarts = rendu.flatMap((admis, k) =>
      admis === v.main[k] ||
      (admis && estPhraseStricte(v.segments[k]!, v.segments.slice(0, k).join("")))
        ? []
        : [k],
    );
    expect(ecarts).toEqual([]);
  });
});
