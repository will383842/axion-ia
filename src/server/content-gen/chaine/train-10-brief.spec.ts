/**
 * Train 10b, lot 2 : FAQ sans redite, faits des apports chiffrés, consignes du rédacteur, calcul
 * d'un exemple fictif, phrase « à nuancer » gardée, lien interne répété. Cas de deux articles réels.
 */
import { describe, expect, it } from "vitest";
import { reparerMecaniquement } from "./branchement/reparation-mecanique";
import { nuanceAGarder } from "./orchestrateur";
import { CompteurCout, type AppelModele, type SourceLue } from "./roles/commun";
import { CONSIGNE_CALCUL, editerForme } from "./roles/editeur-forme";
import { fusionnerEdition, type EntreeFusion } from "./roles/fusion-edition";
import { PROMPT_REDACTEUR_SYSTEME, type ArticleRedige } from "./roles/redacteur";
import {
  REFERENCE_FAQ_SEULE,
  SYSTEM_STRATEG,
  ajouterFaitsDesApports,
  cleQuestion,
  strategeBrief,
  type EntreeStrateg,
} from "./roles/strateg-brief";

// ── A. La FAQ ne redit pas les intertitres ────────────────────────────────────

const BESOIN = "Comment réduire le taux de rebut en décolletage ?";
const H2 = [
  "Quelle différence entre rebut et retouche ?",
  "Comment mesurer le taux de rebut ?",
  "Quelles causes de rebut vérifier en premier ?",
  "Comment suivre une action corrective ?",
];
const LIBRES = ["Qui relève le taux de rebut à l'atelier ?", "Quand arrêter une série en rebut ?"];
const texte = (n: number) => Array.from({ length: n }, (_, i) => `mot${i}`).join(" ");

async function brief(connues: string[], proposees: string[] = [], faqPrevue: number[] = []) {
  const sources: SourceLue[] = [1, 2, 3].map((n) => ({
    url: `https://exemple${n}.fr/page`,
    titre: "P",
    texte: texte(1200),
  }));
  const entree: EntreeStrateg = {
    besoin: { question: BESOIN, origine: "plan-editorial", reference: "plan n° 1" },
    noteTerrain: "Un atelier de décolletage de 30 personnes note ses rebuts sur papier.",
    questionsConnues: [BESOIN, ...connues].map((question) => ({
      question,
      origine: "search-console" as const,
      reference: "requête",
    })),
    urlCouvrante: () => null,
    pageProprietaire: () => null,
    donneePropreDisponible: false,
    urlSite: "https://axion-ia.com",
  };
  const appel: AppelModele = async () => ({
    coutUsd: 0.1,
    sources,
    texte: JSON.stringify({
      verdict: "brief",
      intention: "informational",
      gabaritCible: "analyse",
      motCle: "taux de rebut décolletage",
      h1: BESOIN,
      lecteur: { profil: "pme", metier: "dirigeant d'atelier" },
      angleUnique: "Relever la cause avant d'acheter un outil.",
      questions: [
        { question: BESOIN, origine: "search-console", reference: "requête", principale: true },
        ...connues.map((question) => ({
          question,
          origine: "search-console",
          reference: "requête",
        })),
        // Proposées sans page d'origine : elles sont écartées des questions réelles.
        ...proposees.map((question) => ({
          question,
          origine: "autre-source",
          reference: "https://exemple1.fr/page",
        })),
      ],
      faitsACollecter: ["Quel est le taux de rebut moyen publié ?"],
      planHn: H2.map((intitule) => ({
        type: "informatif",
        intitule,
        question: null,
        blocAttendu: null,
      })),
      faqPrevue,
      apportsReserves: [
        { type: "A", description: "Exemple type étiqueté." },
        { type: "C", description: "Angle français." },
      ],
    }),
  });
  const r = await strategeBrief(entree, appel, new CompteurCout());
  if (r.verdict !== "brief_pret") throw new Error(JSON.stringify(r));
  return r;
}
const faqDe = (r: Awaited<ReturnType<typeof brief>>) =>
  r.structure.faqPrevue.map((i) => r.brief.questions[i]!.question);

describe("A : FAQ du brief", () => {
  it("reconnaît une quasi-répétition, pas deux questions différentes", () => {
    expect(cleQuestion("Quelle est la différence entre rebut et retouche ?")).toBe(
      cleQuestion(H2[0]!),
    );
    expect(cleQuestion("Comment mesurer le taux de rebut ?")).not.toBe(
      cleQuestion("Pourquoi mesurer le taux de rebut ?"),
    );
    expect(cleQuestion("Passer du papier à l'écran ?")).not.toBe(
      cleQuestion("Passer de l'écran au papier ?"),
    );
  });

  it("une question sans origine passe avant toute reprise d'un H2, et n'en prétend aucune", async () => {
    const sansOrigine = "Comment noter un rebut sur la fiche de série ?";
    const r = await brief([...LIBRES, H2[1]!], [sansOrigine], [3]);
    expect(faqDe(r)).toEqual([...LIBRES, sansOrigine]);
    expect(r.brief.questions.find((q) => q.question === sansOrigine)?.reference).toBe(
      REFERENCE_FAQ_SEULE,
    );
  });

  it("une question sans origine hors sujet ou incompréhensible seule reste dehors", async () => {
    const r = await brief(LIBRES, [
      "Quelle recette de cuisine préparer ce soir ?",
      "Et comment la corriger ensuite ?",
    ]);
    expect(faqDe(r)).toEqual(LIBRES);
    expect(r.brief.questions).toHaveLength(3);
  });

  it("une seule reprise d'un H2, en dernier recours, quasi-répétition comprise", async () => {
    const redite = "Quelle est la différence entre rebut et retouche ?";
    const r = await brief([redite, H2[1]!, H2[2]!, ...LIBRES]);
    expect(faqDe(r)).toEqual([...LIBRES, redite]);
  });

  it("trois questions distinctes suffisent : aucune reprise", async () => {
    const trois = [...LIBRES, "Que coûte une série refaite ?"];
    const r = await brief([H2[1]!, ...trois], [], [1]);
    expect(faqDe(r)).toEqual(trois);
  });

  it("les consignes demandent cinq questions hors intertitres et acceptent trois", () => {
    expect(SYSTEM_STRATEG).toContain(
      "au moins cinq questions de lecteur qui ne sont PAS des intertitres du plan",
    );
    expect(PROMPT_REDACTEUR_SYSTEME).toContain(
      "Si le brief n'en fournit pas 3, laisse la FAQ vide",
    );
  });
});

// ── B. Faits des apports chiffrés, angle ──────────────────────────────────────

const APPORT_B = {
  type: "B",
  description: "Coût de la non-qualité : 5 % du chiffre d'affaires, selon l'AFNOR.",
};

describe("B : brief", () => {
  it("le sujet d'un apport B chiffré et sourcé rejoint les faits à collecter", () => {
    const r = ajouterFaitsDesApports(["Quel est le délai de paiement ?"], [APPORT_B]);
    expect(r.faits).toHaveLength(2);
    expect(r.faits[1]).toContain("non-qualité");
  });

  it.each([
    ["sans source", { type: "B", description: "Un rebut de 5 % sur la série." }],
    ["sans chiffre", { type: "B", description: "Le coût de la non-qualité, selon l'AFNOR." }],
    ["année et norme seules", { type: "B", description: "Selon l'AFNOR, ISO 9001 version 2015." }],
    ["autre type", { ...APPORT_B, type: "A" }],
  ])("%s : rien n'est ajouté", (_cas, apport) => {
    expect(ajouterFaitsDesApports([], [apport]).faits).toEqual([]);
  });

  it("déjà présent : pas de doublon ; liste pleine : rien n'est retiré, c'est signalé", () => {
    const present = ["Quel coût de la non-qualité en part du chiffre d'affaires selon l'AFNOR ?"];
    expect(ajouterFaitsDesApports(present, [APPORT_B]).faits).toEqual(present);
    const pleine = Array.from({ length: 20 }, (_, i) => `Question ${i} ?`);
    const r = ajouterFaitsDesApports(pleine, [APPORT_B]);
    expect(r.faits).toEqual(pleine);
    expect(r.nonAjoutes).toHaveLength(1);
  });

  it("l'angle n'affirme pas d'ordre de grandeur sans source", () => {
    expect(SYSTEM_STRATEG).toContain("aucun ordre de grandeur sans source");
  });
});

// ── C. Consignes au rédacteur ─────────────────────────────────────────────────

describe("C : consignes au rédacteur", () => {
  it.each([
    "écris toutes les hypothèses et tout arrondi",
    "compte le coût de la solution elle-même",
    "jamais présenter un temps rendu comme de l'argent encaissé",
    "pièces bonnes divisées par (1 moins le taux)",
    "le résultat des années suivantes",
    "contredit les chiffres du tableau",
    "Si le titre porte un lieu",
    "jamais seulement « la norme »",
    "mot de métier principal du titre",
    "40 à 60 mots",
    "qui en limite la portée",
    "seul un H2 auquel l'article ne peut pas répondre est reformulé",
  ])("%s", (attendu) => {
    expect(PROMPT_REDACTEUR_SYSTEME.toLowerCase()).toContain(attendu.toLowerCase());
  });

  it("ne garde pas la consigne qui interdisait d'écrire le gain", () => {
    expect(PROMPT_REDACTEUR_SYSTEME).not.toContain("Ne redis pas ces résultats");
  });
});

// ── D. L'éditeur applique la correction de calcul ─────────────────────────────

const INTRO = "<p>Exemple type, non tiré d'un client réel.</p>";
const exemple = (hypotheses: string, total: string) =>
  `<h2>Que coûte le rebut ?</h2>${INTRO}<p>Hypothèses de calcul : ${hypotheses}</p>` +
  `<table><tr><td>Coût de la première année</td><td>${total}</td></tr></table>`;
const AVANT = exemple("200 pièces rebutées à 4 € pièce.", "800 €");
const APRES = exemple("200 pièces rebutées à 4 € pièce, outil à 300 €.", "1 100 €");

const article = (bodyHtml: string): ArticleRedige => ({
  directAnswer: "Le rebut se chiffre avant de se corriger.",
  bodyHtml,
  faq: [],
  h1DansSortieBrute: false,
});
const AVIS = [
  { section: 0, probleme: "Le coût de l'outil manque au calcul.", attendu: "Ajouter ce coût." },
];
const entreeFusion = (o: Record<string, unknown> = {}) =>
  ({
    brief: { questions: [], motCle: "rebut" },
    structure: {
      h1: BESOIN,
      planHn: [{ type: "informatif", intitule: "Que coûte le rebut ?" }],
      liensInternes: [],
      gabaritCible: "analyse",
      fourchetteMots: { min: 1, max: 5000 },
    },
    faits: [],
    maintenant: new Date("2026-12-31T00:00:00Z"),
    avis: AVIS,
    ...o,
  }) as unknown as EntreeFusion;
const fusion = (avant: string, apres: string, o: Record<string, unknown> = {}) =>
  fusionnerEdition(article(avant), article(apres), entreeFusion(o));

describe("D : calcul d'un exemple fictif", () => {
  it("le coût de l'outil demandé par l'expert est ajouté et recalculé", () => {
    const r = fusion(AVANT, APRES);
    expect(r.motifRejet).toBeNull();
    expect(r.article.bodyHtml).toBe(APRES);
  });

  it("sans avis de calcul, l'exemple et son tableau restent ceux d'origine", () => {
    expect(fusion(AVANT, APRES, { avis: [] }).article.bodyHtml).toBe(AVANT);
  });

  it("sans mention d'exemple fictif, les chiffres restent ceux d'origine", () => {
    const sans = (h: string) => h.replace(INTRO, "");
    expect(fusion(sans(AVANT), sans(APRES)).article.bodyHtml).toBe(sans(AVANT));
  });

  it("un chiffre hors de l'exemple reste intouchable", () => {
    const source = (n: string) => `<h2>Que coûte le rebut ?</h2><p>La norme vise ${n} cas.</p>`;
    const avant = source("12") + AVANT.replace(/<h2>.*?<\/h2>/, "");
    const apres = source("15") + APRES.replace(/<h2>.*?<\/h2>/, "");
    expect(fusion(avant, apres).article.bodyHtml).toContain("12 cas");
  });

  it("l'éditeur ne reçoit l'exception que pour un avis de calcul", async () => {
    const systemes: string[] = [];
    const appel: AppelModele = async (r) => {
      systemes.push(r.system);
      return { texte: JSON.stringify(article(AVANT)), coutUsd: 0.1 };
    };
    for (const avis of [AVIS, []]) {
      await editerForme(
        { ...entreeFusion(), article: article(AVANT), avis } as never,
        appel,
        new CompteurCout(),
      );
    }
    expect(systemes[0]).toContain(CONSIGNE_CALCUL);
    expect(systemes[1]).not.toContain(CONSIGNE_CALCUL);
  });
});

describe("D : phrase « à nuancer »", () => {
  it("la définition du décolletage, juste et sans chiffre, est gardée", () => {
    const definition = "Le décolletage usine des pièces à partir d'une barre de métal.";
    expect(nuanceAGarder(definition, "Aucune source du dossier ne la donne.")).toBe(true);
    expect(nuanceAGarder(definition, "La source la contredit.")).toBe(false);
  });

  it.each(["Le rebut touche 5 % des pièces.", "L'entreprise doit tenir un registre des rebuts."])(
    "chiffre ou obligation : %s",
    (phrase) => {
      expect(nuanceAGarder(phrase, undefined)).toBe(false);
    },
  );
});

// ── E. Lien interne répété ────────────────────────────────────────────────────

const corpsRepare = (bodyHtml: string) =>
  reparerMecaniquement({ article: article(bodyHtml), metaDescription: "m" });

describe("E : lien interne répété", () => {
  it("garde le premier lien, le second devient du texte", () => {
    const r = corpsRepare(
      "<p>Voir <a href='/fr/implementation/processus'>nos processus</a>.</p>" +
        '<p>Puis <a href="/fr/implementation/processus/">la méthode</a>.</p>',
    );
    expect(r.article.bodyHtml).toBe(
      "<p>Voir <a href='/fr/implementation/processus'>nos processus</a>.</p><p>Puis la méthode.</p>",
    );
    expect(r.reparations).toContain("lien_interne_repete_retire");
  });

  it.each([
    "<p><a href='/fr/a'>A</a> <a href='/fr/b'>B</a></p>",
    "<p><a href='/fr/glossaire#a'>A</a> <a href='/fr/glossaire#b'>B</a></p>",
    "<p><a href='https://exemple.fr/x'>A</a> <a href='https://exemple.fr/x'>B</a></p>",
    "<p><a href='/fr/contact'>Écrire</a> <a href='/fr/contact'>Nous écrire</a></p>",
  ])("laisse intact : %s", (corps) => {
    expect(corpsRepare(corps).article.bodyHtml).toBe(corps);
  });
});
