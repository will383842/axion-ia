import { describe, expect, it } from "vitest";
import {
  SLUGS_AUTORISES,
  formulesVoisines,
  remplacerDansFaq,
  remplacerDansTexte,
} from "../../../scripts/corriger-quatre-actualites-regles";

const r = (t: string) => remplacerDansTexte(t).texte;

describe("« Diagnostic IA gratuit »", () => {
  it.each([
    // majuscule en tête de phrase, de titre, de bloc ou de ligne
    ["Diagnostic IA gratuit", "Un premier échange gratuit"],
    ["Fin. Diagnostic IA gratuit.", "Fin. Un premier échange gratuit."],
    ["<h2>Diagnostic IA gratuit</h2>", "<h2>Un premier échange gratuit</h2>"],
    [
      '<p>Oui.</p>\n<p><a href="/appel">Diagnostic IA gratuit</a></p>',
      '<p>Oui.</p>\n<p><a href="/appel">Un premier échange gratuit</a></p>',
    ],
    ["Une ligne\n- Diagnostic IA gratuit", "Une ligne\n- Un premier échange gratuit"],
    ['<img alt="Diagnostic IA gratuit">', '<img alt="Un premier échange gratuit">'],
    // minuscule en cours de phrase
    ["Nous proposons : Diagnostic IA gratuit", "Nous proposons : un premier échange gratuit"],
    ["<p>Demandez\nDiagnostic IA gratuit</p>", "<p>Demandez\nun premier échange gratuit</p>"],
    // le déterminant présent est gardé, « un » n'est pas doublé
    ["Demandez un Diagnostic IA gratuit.", "Demandez un premier échange gratuit."],
    ["Réservez votre Diagnostic IA gratuit", "Réservez votre premier échange gratuit"],
    ["un <strong>Diagnostic IA gratuit</strong>", "un <strong>premier échange gratuit</strong>"],
    ["Un « Diagnostic IA gratuit »", "Un « premier échange gratuit »"],
    // élision, avec l'apostrophe déjà en usage dans le texte
    ["Profitez de Diagnostic IA gratuit", "Profitez d'un premier échange gratuit"],
    ["L’IA : besoin de Diagnostic IA gratuit", "L’IA : besoin d’un premier échange gratuit"],
    // espaces insécables
    ["un Diagnostic\u00a0IA\u202fgratuit", "un premier échange gratuit"],
    ["un Diagnostic&nbsp;IA gratuit", "un premier échange gratuit"],
  ])("%j → %j", (avant, apres) => expect(r(avant)).toBe(apres));

  it("laisse les autres formules en place, mais les signale", () => {
    for (const t of ["un Diagnostic IA", "un diagnostic IA gratuit", "Diagnostic IA gratuits"]) {
      expect(r(t)).toBe(t);
      expect(formulesVoisines(t)).toHaveLength(1);
    }
  });
});

describe("« Diagnostic IA » en lien vers l'audit, suivi de « gratuit » (champ body)", () => {
  const corps = (t: string) => remplacerDansTexte(t, { corpsHtml: true });

  it.each(
    ["/audit", "/fr/audit"].flatMap((href) => [
      [
        `<p>Axion-IA.com propose un <a href="${href}">Diagnostic IA</a> gratuit, facultatif.</p>`,
        "<p>Axion-IA.com propose un premier échange gratuit, facultatif.</p>",
      ],
      [
        `<p>Le <a href="${href}">Diagnostic IA</a> gratuit, sans engagement, permet de cadrer.</p>`,
        "<p>Le premier échange gratuit, sans engagement, permet de cadrer.</p>",
      ],
    ]),
  )("%j → %j, puis plus rien", (avant, apres) => {
    const un = corps(avant);
    expect(un.texte).toBe(apres);
    expect(un.occurrences).toHaveLength(1);
    expect(formulesVoisines(un.texte)).toEqual([]);
    expect(corps(un.texte)).toEqual({ texte: apres, occurrences: [] });
  });

  it("accepte d'autres attributs et une espace insécable", () => {
    expect(
      corps('un <a class="x" href="/audit" title="y">Diagnostic&nbsp;IA</a>\u00a0gratuit').texte,
    ).toBe("un premier échange gratuit");
  });

  it("accepte plusieurs attributs avant href, même sur deux lignes", () => {
    expect(
      corps(
        'un <a class="x" target="_blank"\n  rel="noopener" href="/audit">Diagnostic IA</a> gratuit',
      ).texte,
    ).toBe("un premier échange gratuit");
  });

  it("ne touche ni un autre lien, ni la formule sans « gratuit », ni les autres champs", () => {
    for (const t of [
      'un <a href="/appel">Diagnostic IA</a> gratuit',
      'un <a href="/audit/pme">Diagnostic IA</a> gratuit',
      'un <a href="/audit">Diagnostic IA</a> complet',
      'un <a href="/audit">audit IA approfondi</a> gratuit',
    ]) {
      expect(corps(t)).toEqual({ texte: t, occurrences: [] });
    }
    const lien = 'un <a href="/audit">Diagnostic IA</a> gratuit';
    expect(remplacerDansTexte(lien)).toEqual({ texte: lien, occurrences: [] });
    expect(formulesVoisines(lien)).toHaveLength(1);
  });
});

describe("« Pour une direction d'ETI ou de grand groupe »", () => {
  it.each(["'", "’", "&#39;", "&rsquo;"])("apostrophe %s", (a) => {
    expect(r(`<h2>Pour une direction d${a}ETI ou de grand groupe</h2>`)).toBe(
      "<h2>Pour une direction de TPE ou de PME</h2>",
    );
  });
  it("ne touche pas une phrase voisine", () => {
    const t = "Pour une direction d'ETI, un grand groupe.";
    expect(r(t)).toBe(t);
  });
});

describe("ensemble", () => {
  it("compte, montre l'avant et l'après, et ne change plus rien au second passage", () => {
    const t =
      "Pour une direction d’ETI ou de grand groupe : un Diagnostic IA gratuit. Diagnostic IA gratuit.";
    const un = remplacerDansTexte(t);
    expect(un.texte).toBe(
      "Pour une direction de TPE ou de PME : un premier échange gratuit. Un premier échange gratuit.",
    );
    expect(un.occurrences).toHaveLength(3);
    expect(un.occurrences[1]?.avant).toContain("[Diagnostic IA gratuit]");
    expect(un.occurrences[1]?.apres).toContain("[premier échange gratuit]");
    expect(remplacerDansTexte(un.texte)).toEqual({ texte: un.texte, occurrences: [] });
  });

  it("FAQ : questions et réponses seulement, sous toutes les formes lues par la page", () => {
    const q = "Diagnostic IA gratuit";
    const ok = "Un premier échange gratuit";
    expect(remplacerDansFaq([{ question: q, answer: q, source: q }])).toMatchObject({
      valeur: [{ question: ok, answer: ok, source: q }],
      occurrences: [{}, {}],
    });
    expect(
      remplacerDansFaq({ outline: q, mainEntity: [{ name: q, acceptedAnswer: { text: q } }] })
        .valeur,
    ).toEqual({ outline: q, mainEntity: [{ name: ok, acceptedAnswer: { text: ok } }] });
    expect(remplacerDansFaq(null)).toEqual({ valeur: null, occurrences: [] });
  });

  it("la liste blanche porte exactement les quatre slugs décidés", () => {
    expect([...SLUGS_AUTORISES].sort()).toEqual([
      "aws-quick-grande-echelle-quatre-axes-dxc",
      "enquete-anthropic-ia-plus-sure-attente-principale",
      "muse-ember-1-1-meta-petit-modele-entreprise",
      "paddock-pro-churchill-downs-assistant-ia-pic-de-trafic",
    ]);
  });
});
