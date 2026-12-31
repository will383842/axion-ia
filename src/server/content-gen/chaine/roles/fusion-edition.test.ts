/** L'édition est gardée morceau par morceau : phrases relevées sur deux essais réels. */
import { describe, expect, it } from "vitest";
import { PARAGRAPHE_JOURNEE_IA } from "./offre-maison";
import { fusionnerEdition, type EntreeFusion } from "./fusion-edition";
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
