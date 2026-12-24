/** Tests : seuls les nombres porteurs d'une mesure sont contrôlés (AUD-L5b-3). */

import { afterEach, describe, expect, it, vi } from "vitest";
import { ALL_EXTERNAL_LINKS } from "@/data/external-links/master";
import { evaluerBarrieresRelecture } from "../../quality/barrieres-publication";
import { controlerChiffresDansExtrait } from "../chiffres-dans-extrait";

const A = ALL_EXTERNAL_LINKS[0]!;
const lien = `<a href="${A.url}">source</a>`;
const controler = (phrase: string, extrait: string) =>
  controlerChiffresDansExtrait(`<p>Selon ${lien}, ${phrase}</p>`, () => extrait);
const absents = (phrase: string, extrait: string): string[] =>
  controler(phrase, extrait).absents.map((a) => a.nombre);

describe("nombres qui ne sont pas des mesures : jamais retenus", () => {
  it.each([
    ["date", "le texte date du 14 mars 2025."],
    ["date chiffrée", "le texte date du 14/03/2025."],
    ["année", "en 2025 la règle change."],
    ["article de loi", "l'article 50 du règlement s'applique."],
    ["article L.", "l'article L. 6353-1 s'applique."],
    ["article à point décimal", "l'article 6,1 du règlement s'applique."],
    ["norme ISO", "la norme ISO 42001 encadre ce point."],
    ["norme ISO/IEC", "la norme ISO/IEC 27001:2022 encadre ce point."],
    ["version", "la version 4,5 du logiciel est sortie."],
    ["version collée", "le modèle GPT-4.5 est sorti."],
    ["version à points", "la version 2.3.1 est sortie."],
    ["page", "le détail est en page 37 du rapport."],
    ["téléphone", "appelez le 01 23 45 67 89."],
    ["téléphone international", "appelez le +33 1 23 45 67 89."],
  ])("%s", (_nom, phrase) => {
    expect(controler(phrase, "Rien ici.")).toEqual({ absents: [], nonVerifiables: [] });
  });
});

describe("entier nu : compté comme non vérifiable, jamais retenu", () => {
  it("laisse une trace", () => {
    const r = controler("le guide liste 25 bonnes pratiques.", "Rien ici.");
    expect(r.absents).toEqual([]);
    expect(r.nonVerifiables).toHaveLength(1);
  });
});

describe("mesures : toujours contrôlées", () => {
  it.each([
    ["42 % des PME.", "42%"],
    ["42 pour cent des PME.", "42%"],
    ["un budget de 500 euros.", "500€"],
    ["un budget de 1990 €.", "1990€"],
    ["350 000 entreprises.", "350000"],
    ["1 200 000 emplois.", "1200000"],
    ["300 PME interrogées.", "300"],
    ["45 collaborateurs.", "45"],
    ["18 mois de travail.", "18"],
    ["2 500 dollars.", "2500"],
    ["des coûts multipliés par 12.", "12"],
    ["une hausse de 25 points.", "25point"],
    ["un budget de 12 k euros.", "12k€"],
    ["un marché de 3 millions d'euros.", "3million€"],
    ["un gain de 6 heures.", "6heure"],
    ["un délai de 8 jours.", "8jour"],
    ["une équipe de 9 salariés.", "9salarié"],
    ["un score de 4,7.", "4.7"],
    ["des résultats 3 fois plus rapides.", "3"],
  ])("%s", (phrase, attendu) => {
    expect(absents(phrase, "Rien ici.")).toEqual([attendu]);
  });

  it("8 PME sur 10", () => {
    expect(absents("8 PME sur 10 sont concernées.", "Rien ici.")).toEqual(["8", "10"]);
    expect(absents("8 PME sur 10 sont concernées.", "Soit 8 entreprises sur 10.")).toEqual([]);
  });
});

describe("jamais plus de retenues qu'à 75dc9151", () => {
  it.each([
    "en 3 points.",
    "les 5 points à vérifier.",
    "une hausse de 7 points.",
    "un budget de 5 euros.",
    "un budget de 2 000 euros.",
    "soit 8 pour cent.",
    "un marché de 3 Md EUR.",
    "un marché de 3 Md€.",
    "un marché de 3 M euros.",
    "environ 2 000 emplois.",
  ])("%s : non vérifiable, pas absent", (phrase) => {
    const r = controler(phrase, "Rien ici.");
    expect(r.absents).toEqual([]);
    expect(r.nonVerifiables).toHaveLength(1);
  });

  it("« en 1990 » n'est pas retenu", () => {
    expect(controler("en 1990 la règle change.", "Rien ici.")).toEqual({
      absents: [],
      nonVerifiables: [],
    });
  });

  it("chiffre retenu avant puis détaché de sa source par le découpage : il laisse une trace", () => {
    const html = `<p>Voir ${lien}. 42 % des PME sont concernées.</p>`;
    const r = controlerChiffresDansExtrait(html, () => "Rien ici.");
    expect(r.absents).toEqual([]);
    expect(r.nonVerifiables).toHaveLength(1);
  });

  it("découpage après une abréviation : rien n'est ajouté", () => {
    const html = `<p>Il y a 42 % de cas, voir art. Voir ${lien}.</p>`;
    expect(controlerChiffresDansExtrait(html, () => "Rien ici.").absents).toHaveLength(0);
  });
});

describe("égalité des écritures et arrondi", () => {
  it.each([
    ["4,1 millions de postes.", "Soit 4 100 000 postes."],
    ["4 100 000 postes, soit 9 %.", "Soit 4,1 millions de postes et 9 %."],
    ["un budget de 12 k euros.", "Un budget de 12 000 euros."],
    ["un budget de 12 000 €.", "Un budget de 12 k€."],
    ["un budget de 12\u00a0000\u202feuros.", "Un budget de 12.000 euros."],
    ["un budget de 12&nbsp;000 &euro;.", "Un budget de 12 000 EUR ou 12 000 €."],
    ["un marché de 3 milliards d’euros.", "Un marché de 3 000 000 000 €."],
    ["43 % des PME.", "Soit 42,7 % des PME."],
    ["4,1 millions de postes.", "Soit 4 123 000 postes."],
    ["1,2 k postes.", "Soit 1 200 postes."],
    ["1 200 postes.", "Soit 1,2 k postes."],
    ["un gain de 6 heures.", "Un gain de 6h par semaine."],
  ])("accepté : %s / %s", (phrase, extrait) => {
    expect(controler(phrase, extrait)).toEqual({ absents: [], nonVerifiables: [] });
  });

  it.each([
    ["43 % des PME.", "Soit 34 % des PME."],
    ["43 % des PME.", "Soit 42,4 % des PME."],
    ["42,7 % des PME.", "Soit 43 % des PME."],
    ["4,1 millions de postes.", "Soit 4 200 000 postes."],
    ["un budget de 12 000 euros.", "Un budget de 12 040 euros."],
    ["100 % des PME.", "Soit 99,5 % des PME."],
  ])("refusé : %s / %s", (phrase, extrait) => {
    expect(absents(phrase, extrait)).toHaveLength(1);
  });
});

describe("découpage en phrases", () => {
  it.each([
    ["un chiffre", "42 % des PME sont concernées."],
    ["un guillemet français", "« La hausse atteint 42 % » selon nous."],
    ["un guillemet droit", '"La hausse atteint 42 %" selon nous.'],
  ])("la phrase suivante commence par %s : elle est séparée", (_nom, suite) => {
    const html = `<p>Voir ${lien}. ${suite}</p>`;
    expect(controlerChiffresDansExtrait(html, () => "Rien ici.").absents).toEqual([]);
  });

  it("la phrase commençant par un chiffre et portant le lien est retenue seule", () => {
    const html = `<p>Il y a 9 % de cas. 42 % des PME sont concernées selon ${lien}.</p>`;
    const r = controlerChiffresDansExtrait(html, () => "Rien ici.");
    expect(r.absents.map((a) => a.nombre)).toEqual(["42%"]);
    expect(r.absents[0]?.phrase.startsWith("42 %")).toBe(true);
  });
});

describe("réglages éteints", () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    ["", ""],
    ["1", "true"],
    ["true", "TRUE"],
  ])("« %s » / « %s » : aucune barrière", (chiffre, sources) => {
    vi.stubEnv("CONTENU_CHIFFRE_DANS_EXTRAIT", chiffre);
    vi.stubEnv("CONTENU_SOURCES_AVEC_EXTRAIT", sources);
    const barrieres = evaluerBarrieresRelecture({
      contentType: "blog_article",
      corpus: new Map(),
      ancreVille: false,
      output: {
        directAnswer: "Réponse directe saine sur un sujet précis de déploiement.",
        bodyHtml: `<h2>A</h2><p>Selon ${lien}, 42 % des PME.</p><h2>B</h2>`,
        faq: [],
        wordCount: 1000,
        kbEntryIds: ["kb-1"],
        plannedH2Count: 2,
      },
    });
    expect(barrieres.map((b) => b.code)).not.toContain("chiffre-absent-extrait");
  });
});
