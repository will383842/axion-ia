/**
 * C44 : au plafond de réécritures, réparation MÉCANIQUE des défauts de fond (retraits seuls) avant
 * l'abandon. Le contrôle (`analyserArticle`) est le VRAI ; seuls les rôles payants sont simulés.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./roles/strateg-brief", async (original) => ({
  ...(await original<object>()),
  strategeBrief: vi.fn(),
}));
vi.mock("./roles/collecteur-faits", async (original) => ({
  ...(await original<object>()),
  collecterFaits: vi.fn(),
}));
vi.mock("./roles/redacteur", async (original) => ({
  ...(await original<object>()),
  redigerArticle: vi.fn(),
  reecrireSections: vi.fn(),
}));
vi.mock("./roles/expert-critique", async (original) => ({
  ...(await original<object>()),
  critiquerArticle: vi.fn(),
}));
vi.mock("./roles/verificateur-faits", () => ({ verifierFaits: vi.fn() }));
vi.mock("./roles/editeur-forme", () => ({ editerForme: vi.fn() }));

import {
  lancerContenu,
  lancerRelecture,
  type ArticleDepose,
  type Besoin,
  type LigneRefusChaine,
  type PortsChaine,
} from "./orchestrateur";
import {
  CODES_REPARABLES,
  FAQ_MIN_APRES_RETRAIT,
  FAQ_MIN_APRES_RETRAIT_GABARIT_FAQ,
  reparerDefautsDeFond,
} from "./reparation-fond";
import { SEUILS_GEO } from "../porte-qualite/criteres/geo";
import { strategeBrief, QUESTIONS_FAQ_MIN } from "./roles/strateg-brief";
import { collecterFaits } from "./roles/collecteur-faits";
import {
  analyserArticle,
  redigerArticle,
  reecrireSections,
  type ArticleRedige,
  type EntreeRedaction,
} from "./roles/redacteur";
import { critiquerArticle } from "./roles/expert-critique";
import { verifierFaits } from "./roles/verificateur-faits";
import { editerForme } from "./roles/editeur-forme";
import { CRITERES_BLOQUANTS } from "./codes-refus";
import type { ResultatAppelPorte } from "./contrat-porte";

const URL_FAIT = "https://www.insee.fr/fr/statistiques/1";
const faits = [
  {
    enonce: "Des entreprises utilisent un outil.",
    url: URL_FAIT,
    editeur: "Insee",
    datePublication: "2026-03-01",
    extrait: "37 % des entreprises utilisent un outil.",
    valeur: "37 %",
  },
];
const structure = {
  h1: "Comment gagner du temps au bureau ?",
  lecteur: { profil: "pme", metier: "services" },
  faitsACollecter: ["q"],
  planHn: [{ type: "reponse", intitule: "Gagner du temps au bureau" }],
  gabaritCible: "guide",
  liensInternes: ["/fr/audit"],
  fourchetteMots: { min: 10, max: 2000 },
  faqPrevue: [],
  angleUnique: "a",
};
const brief = { motCle: "gagner du temps", intention: "information", questions: [] };

const phrase =
  "Une équipe qui range ses dossiers avec méthode retrouve chaque pièce sans chercher et répond plus vite à ses clients. ";
const remplissage = phrase.repeat(6).trim();
const corps = (ajout: string) =>
  `<h2>Gagner du temps au bureau</h2><p data-aeo="answer">${remplissage}</p><p>${remplissage} ${ajout}</p>`;
const article = (ajout = "", autre: Partial<ArticleRedige> = {}): ArticleRedige => ({
  directAnswer: phrase.repeat(2).trim(),
  bodyHtml: corps(ajout),
  faq: [],
  h1DansSortieBrute: false,
  ...autre,
});
const entree = (autre: object = {}) =>
  ({
    brief,
    structure: { ...structure, ...autre },
    faits,
    maintenant: new Date("2026-12-26T00:00:00Z"),
  }) as unknown as EntreeRedaction;

const HORS_DOSSIER = "Cela représente 58 % des dossiers.";
const SANS_SOURCE = "Or 37 % des structures le font.";
const LIEN_INCONNU = 'La <a href="/fr/page-inventee">méthode de rangement</a> aide à commencer.';

const analyse = (a: ArticleRedige, e = entree()) => analyserArticle(e, a);
const reparer = (a: ArticleRedige, e = entree()) => reparerDefautsDeFond(e, a, analyse(a, e));

/** Un article réécrit qui garde `defaut` : la chaîne est au plafond (1 réécriture). */
function preparer(apres: ArticleRedige, extra: ReturnType<typeof analyse> = []) {
  vi.mocked(redigerArticle).mockResolvedValue({
    verdict: "redige",
    article: article(HORS_DOSSIER),
    problemes: analyse(article(HORS_DOSSIER)),
  } as never);
  vi.mocked(reecrireSections).mockResolvedValue({
    verdict: "redige",
    article: apres,
    problemes: [...analyse(apres), ...extra],
  } as never);
}

const porteOk: ResultatAppelPorte = {
  etat: "ok",
  sortie: {
    versionPorte: "v1",
    verdict: "publiable",
    note: 90,
    criteres: CRITERES_BLOQUANTS.map((id) => ({ id, etat: "ok", preuve: "", raison: "" }) as never),
  },
};

function ports() {
  const journal: string[] = [];
  const refus: LigneRefusChaine[] = [];
  const appel = vi.fn();
  const p: PortsChaine = {
    appel,
    maintenant: () => new Date("2026-12-26T00:00:00Z"),
    urlSite: "https://axion-ia.com",
    urlCouvrante: () => null,
    pageProprietaire: () => null,
    testerLien: vi.fn(),
    appelerPorte: async () => porteOk,
    enregistrerRefus: async (l) => void refus.push(l),
    journaliser: async (e) => void journal.push(e.detail ?? e.etat),
    deposerEnRelecture: async () => undefined,
  };
  return { p, journal, refus, appel };
}

const besoin = { contenuId: "c1", sujetSensible: false, strateg: {} } as unknown as Besoin;

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("CONTENT_CHAINE_EDITORIALE", "true");
  for (const r of ["STRATEG", "COLLECTEUR", "REDACTEUR", "EXPERT", "VERIFICATEUR", "EDITEUR"]) {
    vi.stubEnv(`CONTENT_CHAINE_ROLE_${r}`, "true");
  }
  vi.mocked(strategeBrief).mockResolvedValue({
    verdict: "brief_pret",
    brief,
    structure,
    relectureHumaineObligatoire: false,
  } as never);
  vi.mocked(collecterFaits).mockResolvedValue({
    verdict: "dossier_complet",
    faits,
    ecartes: [],
    raison: null,
  } as never);
  vi.mocked(critiquerArticle).mockResolvedValue({
    verdict: "ok",
    notes: {},
    corrections: [],
    codeRefus: null,
  } as never);
  vi.mocked(verifierFaits).mockResolvedValue({
    verdict: "verifie",
    tableau: [],
    corrections: [],
    liensMorts: [],
    codeRefus: null,
  } as never);
  vi.mocked(editerForme).mockImplementation(
    async (e) =>
      ({
        verdict: "inchange",
        article: e.article,
        motifRejet: null,
        renvoiR4: [],
        problemesResiduels: [],
        avertissements: [],
      }) as never,
  );
});
afterEach(() => vi.unstubAllEnvs());

describe("réparation au plafond : la chaîne continue", () => {
  it.each([
    ["chiffre hors dossier", HORS_DOSSIER, "chiffre_hors_dossier", "58"],
    ["chiffre sans source", SANS_SOURCE, "chiffre_sans_source", "37"],
  ])("%s restant : phrase retirée, article déposé", async (_n, defaut, code, chiffre) => {
    expect(analyse(article(defaut)).map((c) => c.probleme)).toContain(code);
    preparer(article(defaut));
    const { p, journal, appel } = ports();
    const r = await lancerContenu(besoin, p);
    expect(r.issue).toBe("a_relire");
    if (r.issue !== "a_relire") return;
    expect(r.contenu.article.bodyHtml).not.toContain(chiffre);
    expect(r.contenu.article.bodyHtml).toContain("Une équipe qui range");
    // Une seule réécriture : la réparation ne compte pas et n'appelle aucun modèle.
    expect(r.contenu.reecrituresFaites).toBe(1);
    expect(reecrireSections).toHaveBeenCalledTimes(1);
    expect(redigerArticle).toHaveBeenCalledTimes(1);
    expect(appel).not.toHaveBeenCalled();
    expect(r.contenu.relectureObligatoire).toBe(true);
    const avis = r.contenu.correctionsARelire!.find((c) => c.probleme === "phrase_retiree")!;
    expect(avis.attendu).toContain(chiffre);
    expect(journal.some((j) => j.startsWith("réparation sans appel") && j.includes(chiffre))).toBe(
      true,
    );
  });

  it("lien non autorisé : balise enlevée, texte gardé", async () => {
    preparer(article(LIEN_INCONNU));
    const { p, journal } = ports();
    const r = await lancerContenu(besoin, p);
    expect(r.issue).toBe("a_relire");
    if (r.issue !== "a_relire") return;
    expect(r.contenu.article.bodyHtml).not.toContain("page-inventee");
    expect(r.contenu.article.bodyHtml).toContain("La méthode de rangement aide à commencer.");
    expect(journal.join("\n")).toContain("lien retiré, texte gardé");
  });
});

describe("réparation au plafond : impossible, le texte est déposé à relire", () => {
  const attendreDepot = async (critere: string, raisonReparation: string) => {
    const { p, refus, journal, appel } = ports();
    const r = await lancerContenu(besoin, p);
    expect(r).toMatchObject({ issue: "a_relire", contenu: { relectureObligatoire: true } });
    const ligne = refus.at(-1)!;
    expect(ligne.critere).toBe(critere);
    expect(ligne.preuve).toContain(critere);
    expect(journal.join("\n")).toContain(`réparation sans appel impossible : ${raisonReparation}`);
    expect(appel).not.toHaveBeenCalled();
    expect(reecrireSections).toHaveBeenCalledTimes(1);
    return r;
  };

  it("défaut de marque restant : le chiffre part, la marque reste signalée", async () => {
    preparer(article(HORS_DOSSIER), [
      { section: 0, probleme: "regle_de_marque", attendu: "Retirer : promesse" },
    ]);
    const { p } = ports();
    const r = await lancerContenu(besoin, p);
    expect(r).toMatchObject({ issue: "a_relire", contenu: { relectureObligatoire: true } });
    if (r.issue !== "a_relire") return;
    expect(r.contenu.article.bodyHtml).not.toContain("58 %");
    expect(r.contenu.correctionsARelire).toEqual(
      expect.arrayContaining([expect.objectContaining({ probleme: "regle_de_marque" })]),
    );
  });

  it.each([
    ["plus de 20 % des mots", article(`${HORS_DOSSIER} `.repeat(30).trim()), "plus de 20 %"],
    [
      "une phrase qui coupe une balise",
      article("<strong>Cela représente 58 % des cas. Et la suite</strong> reste là."),
      "une phrase à retirer coupe une balise",
    ],
    [
      "un chiffre dans un intertitre",
      article("", { bodyHtml: `${corps("")}<h3>Les 58 % à connaître</h3><p>Une suite.</p>` }),
      "rien à retirer",
    ],
  ])("%s", async (_n, apres, raison) => {
    preparer(apres);
    await attendreDepot("chiffre_hors_dossier", raison);
  });
});

describe("bornes de la réparation", () => {
  it("plus de 20 % des mots : abandon", () => {
    const trop = Array.from({ length: 12 }, () => HORS_DOSSIER.repeat(1)).join(" ");
    const lourd = article(`${trop} ${trop} ${trop}`);
    expect(reparer(lourd)).toMatchObject({ ok: false, raison: expect.stringContaining("20 %") });
  });

  it("phrase qui coupe une balise : abandon", () => {
    const coupe = article("<strong>Cela représente 58 % des cas. Et la suite</strong> reste là.");
    expect(reparer(coupe)).toMatchObject({
      ok: false,
      raison: expect.stringContaining("coupe une balise"),
    });
  });

  it.each([
    ["intertitre", "<h3>Les 58 % à connaître</h3><p>Une suite simple.</p>"],
    ["tableau", "<table><tr><td>58 % des dossiers</td></tr></table>"],
    ["paragraphe d'un tableau", `<table><tr><td><p>${HORS_DOSSIER} Fin.</p></td></tr></table>`],
    ["paragraphe devenu vide", `<p>${HORS_DOSSIER}</p>`],
  ])("chiffre dans un %s : abandon", (_n, ajout) => {
    const a = article("", { bodyHtml: corps("") + ajout });
    expect(reparer(a).ok).toBe(false);
  });

  it("chiffre dans le titre d'une section : abandon", () => {
    const a = article("", {
      bodyHtml: corps("").replace("Gagner du temps au bureau", "Gagner 58 % de temps au bureau"),
    });
    expect(reparer(a).ok).toBe(false);
  });

  it("réponse directe qui deviendrait vide : abandon", () => {
    const a = article("", { directAnswer: HORS_DOSSIER });
    expect(reparer(a)).toMatchObject({ ok: false });
  });

  it.each(['<a href="/fr/x">le guide</a> couvre 3 étapes.', 'Selon <a href="/fr/x">ce guide</a>.'])(
    "lien avec chiffre ou attribution : la phrase entière part (%s)",
    (p) => {
      const r = reparer(article(p));
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      expect(r.article.bodyHtml).not.toMatch(/3 étapes|ce guide/);
      expect(r.retraits.every((x) => x.nature === "phrase")).toBe(true);
    },
  );

  it("un organisme nommé dans le texte du lien : la phrase part", () => {
    const r = reparer(article('Lisez la note de <a href="https://exemple.org">Gartner</a> ici.'));
    expect(r.ok && r.article.bodyHtml.includes("Gartner")).toBe(false);
    expect(r.ok).toBe(true);
  });

  it("aucun fait, chiffre ou lien ajouté : le texte réparé est un sous-ensemble de l'ancien", () => {
    const avant = article(`${HORS_DOSSIER} Le reste demeure.`);
    const r = reparer(avant);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.article.bodyHtml).toBe(avant.bodyHtml.replace(`${HORS_DOSSIER} `, ""));
  });

  const question = (i: number, reponse = remplissage) => ({
    question: `Comment ranger le dossier ${"ABCDEFGH"[i]} ?`,
    answer: reponse,
  });

  it("FAQ : question entière retirée si le minimum reste tenu, sinon abandon", () => {
    const faq = (n: number) => [
      ...Array.from({ length: n }, (_, i) => question(i)),
      question(7, HORS_DOSSIER),
    ];
    const ok = reparer(article("", { faq: faq(FAQ_MIN_APRES_RETRAIT) }));
    expect(ok.ok && ok.article.faq).toHaveLength(FAQ_MIN_APRES_RETRAIT);
    expect(reparer(article("", { faq: faq(FAQ_MIN_APRES_RETRAIT - 1) })).ok).toBe(false);
  });

  it("les minimums de FAQ sont ceux des contrôles", () => {
    expect(FAQ_MIN_APRES_RETRAIT).toBe(SEUILS_GEO.faqMin);
    expect(FAQ_MIN_APRES_RETRAIT_GABARIT_FAQ).toBe(QUESTIONS_FAQ_MIN);
    expect([...CODES_REPARABLES]).toEqual([
      "chiffre_hors_dossier",
      "chiffre_sans_source",
      "lien_non_autorise",
    ]);
  });
});

describe("lien retiré : jamais de renvoi vers une page absente", () => {
  const lien = (t: string) => `<a href="/fr/page-inventee">${t}</a>`;
  it.each([
    ["voir", `Voir ${lien("la marche à suivre")} pour commencer.`],
    ["ici", `La méthode est détaillée ${lien("ici")}.`],
    ["selon cette étude", `Le tri aide, selon cette ${lien("étude")}.`],
    ["consultez notre guide", `Consultez notre ${lien("guide")} pour commencer.`],
    ["en savoir plus", `Pour en savoir plus, suivez la ${lien("méthode")}.`],
    ["CI-DESSOUS en capitales", `La ${lien("méthode")} figure CI-DESSOUS.`],
    ["découvrez", `Découvrez la ${lien("méthode")} de rangement.`],
    ["rendez-vous sur", `Rendez-vous sur la ${lien("méthode")} de rangement.`],
    ["montrent", `Les ${lien("travaux")} montrent que le tri aide.`],
    ["des chercheurs", `Des chercheurs ont décrit la ${lien("méthode")}.`],
    ["un observatoire", `Un observatoire recommande la ${lien("méthode")}.`],
  ])("%s : la phrase entière part", (_n, p) => {
    const r = reparer(article(p));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.article.bodyHtml).toBe(article("").bodyHtml.replace(" </p>", "</p>"));
    expect(r.retraits.map((x) => x.nature)).toEqual(["phrase"]);
  });

  it("mots entiers seulement : « pouvoir » et « voici » ne sont pas des renvois", () => {
    const r = reparer(
      article(`Voici de quoi pouvoir ${lien("ranger ses dossiers")} à son rythme.`),
    );
    expect(r.ok && r.article.bodyHtml).toContain(
      "Voici de quoi pouvoir ranger ses dossiers à son rythme.",
    );
  });
});

describe("phrase retirée : la suivante ne la reprend pas dans le vide", () => {
  const motifs = (r: ReturnType<typeof reparer>) => (r.ok ? r.retraits.map((x) => x.motif) : r);

  it("une seule reprise est retirée, sans effet en chaîne", () => {
    const r = reparer(
      article(`${HORS_DOSSIER} Ce chiffre reste élevé. <em>C’est</em> beaucoup. Le reste demeure.`),
    );
    expect(motifs(r)).toEqual(["chiffre_hors_dossier", "reprise_sans_phrase"]);
    expect(r.ok && r.article.bodyHtml).toContain("<em>C’est</em> beaucoup. Le reste demeure.");
    expect(r.ok && r.article.bodyHtml).not.toContain("Ce chiffre");
  });

  it.each(["À l’inverse, rien ne change.", "C&apos;est beaucoup.", "Soit le même ordre."])(
    "reprise reconnue : %s",
    (suite) => {
      expect(motifs(reparer(article(`${HORS_DOSSIER} ${suite}`)))).toEqual([
        "chiffre_hors_dossier",
        "reprise_sans_phrase",
      ]);
    },
  );

  it("une phrase suivante autonome est gardée, et la chaîne de reprises s'arrête là", () => {
    const suite = "Une méthode simple aide. Cela se voit vite.";
    const r = reparer(article(`${HORS_DOSSIER} ${suite}`));
    expect(motifs(r)).toEqual(["chiffre_hors_dossier"]);
    expect(r.ok && r.article.bodyHtml).toContain(suite);
  });

  it("la phrase « Condition : » qui suit part avec la phrase retirée (essai 8)", () => {
    const r = reparer(
      article(`${HORS_DOSSIER} Condition : le décideur est présent. Le reste demeure.`),
    );
    expect(motifs(r)).toEqual(["chiffre_hors_dossier", "reprise_sans_phrase"]);
    expect(r.ok && r.article.bodyHtml).toContain("Le reste demeure.");
    expect(r.ok && r.article.bodyHtml).not.toContain("Condition");
  });

  it("une phrase « Condition : » qui ne suit pas la phrase retirée est gardée", () => {
    const suite = "Une méthode simple aide. Condition : ranger chaque semaine.";
    const r = reparer(article(`${HORS_DOSSIER} ${suite}`));
    expect(motifs(r)).toEqual(["chiffre_hors_dossier"]);
    expect(r.ok && r.article.bodyHtml).toContain(suite);
  });

  it("une phrase « Condition : » dans le paragraphe suivant est gardée", () => {
    const a = article("", { bodyHtml: `${corps(HORS_DOSSIER)}<p>Condition : on range.</p>` });
    const r = reparer(a);
    expect(motifs(r)).toEqual(["chiffre_hors_dossier"]);
    expect(r.ok && r.article.bodyHtml).toContain("<p>Condition : on range.</p>");
  });

  it("une reprise dans le bloc suivant est gardée", () => {
    const a = article("", { bodyHtml: `${corps(HORS_DOSSIER)}<p>Ainsi, on range.</p>` });
    expect(motifs(reparer(a))).toEqual(["chiffre_hors_dossier"]);
  });

  it("la reprise viderait le bloc : seule la phrase fautive part", () => {
    const a = article("", {
      bodyHtml: `${corps("")}<p>${HORS_DOSSIER} Ce taux reste élevé.</p>`,
    });
    const r = reparer(a);
    expect(motifs(r)).toEqual(["chiffre_hors_dossier"]);
    expect(r.ok && r.article.bodyHtml).toContain("<p>Ce taux reste élevé.</p>");
  });

  it("la reprise coupe une balise : seule la phrase fautive part", () => {
    const suite = "<strong>Cela pèse. Et la suite</strong> reste là.";
    const r = reparer(article(`${HORS_DOSSIER} ${suite}`));
    expect(motifs(r)).toEqual(["chiffre_hors_dossier"]);
    expect(r.ok && r.article.bodyHtml).toContain(suite);
  });
});

describe("contexte du contrôle des chiffres : le bloc entier, comme l'analyse", () => {
  it("45 minutes reste si « diagnostic » est dans une autre phrase du même bloc", () => {
    const gardee = "Le diagnostic se prépare avec soin. Il dure 45 minutes.";
    const a = article("", { bodyHtml: `${corps(HORS_DOSSIER)}<p>${gardee}</p>` });
    expect(analyse(a).filter((c) => c.probleme.startsWith("chiffre"))).toHaveLength(1);
    const r = reparer(a);
    expect(r.ok && r.article.bodyHtml).toContain(gardee);
  });
});

describe("voie dépôt : l'abandon au plafond porte critère et preuve", () => {
  it("critère et preuve du dernier contrôle", async () => {
    const depot = {
      contenuId: "d1",
      titre: structure.h1,
      article: article(),
      sourcesDeclarees: [],
      structure,
      sujetSensible: false,
      brief,
    } as unknown as ArticleDepose;
    const corrections = [
      { section: 0, probleme: "chiffre_hors_dossier", attendu: "Retirer le chiffre" },
    ];
    vi.mocked(verifierFaits).mockResolvedValue({
      verdict: "a_corriger",
      tableau: [],
      corrections,
      liensMorts: [],
      codeRefus: null,
    } as never);
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "redige",
      article: article(),
      problemes: corrections,
    } as never);
    const { p, refus } = ports();
    const r = await lancerRelecture(depot, p);
    expect(r).toMatchObject({ issue: "a_relire", contenu: { relectureObligatoire: true } });
    expect(refus.at(-1)).toMatchObject({ critere: "chiffre_hors_dossier" });
    expect(refus.at(-1)!.preuve).toContain("Retirer le chiffre");
  });
});
