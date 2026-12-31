/** L'édition est gardée morceau par morceau : phrases relevées sur deux essais réels. */
import { describe, expect, it } from "vitest";
import { PARAGRAPHE_JOURNEE_IA } from "./offre-maison";
import { fusionnerEdition, retablirBlocs, type EntreeFusion } from "./fusion-edition";
import type { ArticleRedige } from "./redacteur";

const remplissage = (s: string) =>
  `Dans un atelier de plasturgie, la fiche de poste ${s} décrit le réglage, le contrôle et la personne qui vérifie chaque pièce avant son départ.`;
const DEMANDE =
  "Chaque demande de prix est relue par la personne qui connaît la matière et le moule.";
const HYPOTHESE =
  "Le gain de 1 heure par demande est une hypothèse d'exemple : remplacez-la par le temps relevé dans votre atelier.";
const ROI = "Quel ROI attendre d'un projet IA en plasturgie ?";
const DELAI = "Quel est votre délai de réponse pour les devis ?";
const REPONSE =
  "Le retour dépend du temps relevé dans votre atelier et du nombre de demandes traitées.";

const corps = [
  `<h2>Comment traiter une demande de prix ?</h2><p>${DEMANDE}</p><p>${remplissage("devis")}</p>`,
  `<h2>Comment décrire un défaut ?</h2><!--apport:A--><p>${remplissage("défaut")}</p><!--/apport-->`,
  `<!--apport:B--><p>${remplissage("matière")}</p><!--/apport-->`,
  `<h2>Que vérifier avant de signer ?</h2><!--apport:C--><p>${remplissage("contrat")}</p><!--/apport-->`,
  `<h2>Ce que propose la Journée IA</h2><p>${PARAGRAPHE_JOURNEE_IA}</p><p>${remplissage("journée")}</p>`,
].join("");

const origine: ArticleRedige = {
  directAnswer: "Une réponse courte et claire pour un dirigeant d'atelier.",
  bodyHtml: corps,
  faq: [
    { question: ROI, answer: REPONSE },
    { question: DELAI, answer: REPONSE },
  ],
  h1DansSortieBrute: false,
};

const entree = {
  brief: { questions: [], motCle: "plasturgie" },
  structure: {
    h1: "Comment répondre à une demande de prix en plasturgie ?",
    planHn: [
      "Comment traiter une demande de prix ?",
      "Comment décrire un défaut ?",
      "Que vérifier avant de signer ?",
      "Ce que propose la Journée IA",
    ].map((intitule) => ({ type: "informatif", intitule })),
    liensInternes: [],
    gabaritCible: "analyse",
    fourchetteMots: { min: 1, max: 5000 },
  },
  faits: [],
  maintenant: new Date("2026-12-31T00:00:00Z"),
} as unknown as EntreeFusion;

const fusion = (apres: Partial<ArticleRedige>, o: Partial<EntreeFusion> = {}) =>
  fusionnerEdition(origine, { ...origine, ...apres }, { ...entree, ...o });

/** Une correction de forme ailleurs, qui doit rester quoi qu'il arrive au reste. */
const corrige = (h: string) => h.replace("la fiche de poste contrat", "la fiche du poste contrat");

describe("fusionnerEdition", () => {
  it("1 : la phrase chiffrée ajoutée fait revenir son seul bloc", () => {
    const apres = corrige(corps.replace(DEMANDE, `${DEMANDE} ${HYPOTHESE}`)).replace(
      "la fiche de poste devis",
      "la fiche du poste devis",
    );
    const r = fusion({ bodyHtml: apres });
    expect(r.motifRejet).toBeNull();
    expect(r.article.bodyHtml).not.toContain("hypothèse d'exemple");
    expect(r.article.bodyHtml).toContain(`<p>${DEMANDE}</p>`);
    expect(r.article.bodyHtml).toContain("la fiche du poste devis");
    expect(r.article.bodyHtml).toContain("la fiche du poste contrat");
    expect(r.rejets).toContainEqual({ section: 0, motif: "chiffres_modifies" });
  });

  it.each([
    ["2", 0, "Que rapporte un projet IA en plasturgie, comparé à ce qu'il coûte ?"],
    ["3", 1, "En combien de temps répondez-vous aux demandes de devis ?"],
  ])("%s : question reformulée, question d'origine et réponse éditée", (_n, rang, question) => {
    const reponse = "Il dépend du temps relevé dans votre atelier et du nombre de demandes.";
    const faq = origine.faq.map((f, i) => (i === rang ? { question, answer: reponse } : f));
    const r = fusion({ faq });
    expect(r.article.faq[rang]).toEqual({ question: origine.faq[rang]!.question, answer: reponse });
    expect(r.rejets).toEqual([{ section: "faq", motif: "faq_modifiee" }]);
  });

  it("4 : marqueurs d'apport supprimés : ils sont encore là", () => {
    const r = fusion({ bodyHtml: corps.replace(/<!--\/?apport(?::[ABC])?-->/g, "") });
    expect(r.article.bodyHtml).toBe(corps);
    expect(r.rejets.length).toBeGreaterThan(0);
  });

  it("5 : prix ou garantie reformulés : texte d'origine", () => {
    const reformule = PARAGRAPHE_JOURNEE_IA.replace(/\.\s*$/, ", sans surprise.");
    const r = fusion({
      bodyHtml: corrige(corps.replace(PARAGRAPHE_JOURNEE_IA, reformule)),
    });
    expect(r.article.bodyHtml).toContain(PARAGRAPHE_JOURNEE_IA);
    expect(r.article.bodyHtml).not.toContain("sans surprise");
    expect(r.article.bodyHtml).toContain("la fiche du poste contrat");
  });

  it("un tableau reste celui d'origine", () => {
    const table = "<table><tr><td>Défaut</td><td>Cause probable</td></tr></table>";
    const avec = { ...origine, bodyHtml: corps + table };
    const r = fusionnerEdition(
      avec,
      { ...avec, bodyHtml: corps + table.replace("probable", "possible") },
      entree,
    );
    expect(r.article.bodyHtml).toBe(avec.bodyHtml);
  });

  it("une phrase visée par une nuance peut être supprimée, nombre compris", () => {
    const visee = "Comptez 3 relectures par demande.";
    const avec = { ...origine, bodyHtml: corps.replace(DEMANDE, `${DEMANDE} ${visee}`) };
    const nuances = [
      {
        section: 0,
        probleme: "x",
        attendu: "x",
        verification: { affirmation: visee, motif: "a_nuancer" },
      },
    ];
    const sans = { ...avec, bodyHtml: corps };
    expect(fusionnerEdition(avec, sans, { ...entree, nuances }).article.bodyHtml).toBe(corps);
    expect(fusionnerEdition(avec, sans, entree).article.bodyHtml).toBe(avec.bodyHtml);
  });

  it("un H2 de plus : tout le texte corrigé est refusé", () => {
    const r = fusion({ bodyHtml: `${corps}<h2>En plus</h2><p>Relisez.</p>` });
    expect(r.article).toBe(origine);
    expect(r.motifRejet).not.toBeNull();
  });
});

// ── Marqueurs, places et phrases rétablies ────────────────────────────────────────────────────

const P1 = "La fiche de poste décrit le réglage et le contrôle de chaque pièce.";
const P2 = "Le chef d'atelier relit la demande de prix avant son envoi au client.";
const P3 = "Un plan mal lu coûte une série entière et du temps de machine.";
const LOI = "La loi impose cette relecture à chaque atelier.";
const H2 = "<h2>Choisir son outil</h2>";
const art = (bodyHtml: string, reponses: string[] = []): ArticleRedige => ({
  directAnswer: "Une réponse courte.",
  bodyHtml,
  faq: reponses.map((answer, i) => ({ question: `Question ${"abc"[i]} ?`, answer })),
  h1DansSortieBrute: false,
});
const avecPlan = (...titres: string[]) =>
  ({
    ...entree,
    structure: {
      ...entree.structure,
      planHn: titres.map((intitule) => ({ type: "informatif", intitule })),
    },
  }) as unknown as EntreeFusion;
const PLAN = avecPlan("Choisir son outil");

describe("fusionnerEdition : rien ne change de place", () => {
  it.each([
    [
      "marqueur passé au paragraphe suivant",
      `<p><!--apport:A-->${P1}<!--/apport--></p><p>${P2}</p>`,
      `<p>${P1}</p><p><!--apport:A-->${P2}<!--/apport--></p>`,
    ],
    [
      "marqueur déplacé hors des paragraphes",
      `<!--apport:C--><p>${P1}</p><!--/apport--><p>${P2}</p>`,
      `<p>${P1}</p><!--apport:C--><p>${P2}</p><!--/apport-->`,
    ],
    [
      "apport vidé de son texte",
      `<!--apport:C--><p>${P1}</p><!--/apport--><p>${P2}</p>`,
      `<!--apport:C--><!--/apport--><p>${P1}</p><p>${P2}</p>`,
    ],
  ])("%s : texte d'origine", (_n, avant, apres) => {
    const r = fusionnerEdition(art(H2 + avant), art(H2 + apres), PLAN);
    expect(r.article.bodyHtml).toBe(H2 + avant);
    expect(r.rejets).toEqual([{ section: 0, motif: "probleme_introduit" }]);
  });

  it("deux sections permutées sous des titres reformulés : chacune garde son texte", () => {
    const plan = avecPlan("Choisir son outil", "Former son équipe");
    const origine2 = art(`${H2}<p>${P1}</p><h2>Former son équipe</h2><p>${P2}</p>`);
    const r = fusionnerEdition(
      origine2,
      art(`<h2>Comment former ?</h2><p>${P2}</p><h2>Comment choisir ?</h2><p>${P1}</p>`),
      plan,
    );
    expect(r.article.bodyHtml).toBe(origine2.bodyHtml);
  });

  it("deux réponses de FAQ permutées : chacune reste sous sa question", () => {
    const origine2 = art(`${H2}<p>${P1}</p>`, [P2, P3]);
    const faq = [
      { question: "Autre question b ?", answer: P3 },
      { question: "Autre question a ?", answer: P2 },
    ];
    expect(fusionnerEdition(origine2, { ...origine2, faq }, PLAN).article.faq).toEqual(
      origine2.faq,
    );
  });

  it("offre reformulée dans une réponse mise en paragraphe : texte d'origine", () => {
    const origine2 = art(`${H2}<p>${P1}</p>`, [PARAGRAPHE_JOURNEE_IA]);
    const answer = `<p>${PARAGRAPHE_JOURNEE_IA.replace(/\.\s*$/, ", sans surprise.")}</p>`;
    const apres = { ...origine2, faq: [{ ...origine2.faq[0]!, answer }] };
    expect(fusionnerEdition(origine2, apres, PLAN).article.faq).toEqual(origine2.faq);
  });

  it("un seul bloc fautif sur beaucoup : lui seul revient", () => {
    const blocs = Array.from({ length: 12 }, (_, i) => remplissage(`poste${"abcdefghijkl"[i]}`));
    const corps2 = (t: string[]) => H2 + t.map((p) => `<p>${p}</p>`).join("");
    const edites = blocs.map((p) => p.replace("décrit", "détaille"));
    const fautifs = edites.map((p, i) => (i === 7 ? `${p} Comptez 47 % de plus.` : p));
    const r = fusionnerEdition(art(corps2(blocs)), art(corps2(fautifs)), PLAN);
    expect(r.article.bodyHtml).toBe(corps2(edites.map((p, i) => (i === 7 ? blocs[i]! : p))));
  });
});

describe("retablirBlocs", () => {
  it("phrase à deux endroits : les deux reviennent", () => {
    const avant = art(`${H2}<p>${P1}</p><p>${P2}</p>`, [P3]);
    const apres = art(`${H2}<p>${P1} ${LOI}</p><p>${P2} ${LOI}</p>`, [`${P3} ${LOI}`]);
    const r = retablirBlocs(avant, apres, [LOI]);
    expect(r.article).toEqual(avant);
    expect(r.retablies).toEqual([LOI]);
  });

  it("phrase encore là à un endroit non apparié : elle n'est pas dite rétablie", () => {
    const avant = art(`${H2}<p>${P1}</p>`, [P3]);
    const apres = art(`${H2}<p>${P1}</p><p>${P2} ${LOI}</p>`, [`${P3} ${LOI}`]);
    const r = retablirBlocs(avant, apres, [LOI]);
    expect(r.article.faq).toEqual(avant.faq);
    expect(r.article.bodyHtml).toContain(LOI);
    expect(r.retablies).toEqual([]);
    expect(r.retablis).toEqual([P3]);
  });

  it("phrase jamais trouvée : elle n'est pas dite rétablie", () => {
    const r = retablirBlocs(art(`${H2}<p>${P1}</p>`), art(`${H2}<p>${P1} ${LOI}</p>`), [
      LOI,
      "Phrase absente du texte.",
    ]);
    expect(r.retablies).toEqual([LOI]);
  });

  it("chiffre et lien déplacés par l'éditeur : ni perdus ni doublés", () => {
    const lien = '<a href="https://exemple.fr/delai">délai de 60 jours</a>';
    const avant = art(`${H2}<p>${P1} Prévoyez un ${lien}.</p><p>${P2}</p>`);
    const apres = art(`${H2}<p>${P1}</p><p>${P2} La loi fixe un ${lien}.</p>`);
    const r = retablirBlocs(avant, apres, ["La loi fixe un délai de 60 jours."]);
    expect(r.article.bodyHtml).toBe(avant.bodyHtml);
    expect(r.retablies).toHaveLength(1);
  });
});
