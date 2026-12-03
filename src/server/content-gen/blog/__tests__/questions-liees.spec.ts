import { describe, expect, it } from "vitest";

import { choisirQuestionsLiees, type QuestionCandidate } from "../questions-liees";

const angers = {
  slug: "ia-angers-facturation",
  titre: "IA à Angers : automatiser la facturation et la relance des devis",
  categorieId: "cat-1",
  villes: ["angers"],
};

function candidat(
  slug: string,
  titre: string,
  question: string,
  extra: Partial<QuestionCandidate> = {},
): QuestionCandidate {
  return {
    slug,
    titre,
    question,
    categorieId: "cat-1",
    villes: [],
    isNews: false,
    publieLe: new Date("2026-06-01"),
    ...extra,
  };
}

const facturation = candidat(
  "automatiser-facturation",
  "Automatiser la facturation en PME",
  "Par où commencer ?",
  { publieLe: new Date("2026-07-01") },
);
const relance = candidat(
  "relance-devis",
  "Relance des devis et facturation",
  "Combien de temps gagne-t-on ?",
  { publieLe: new Date("2026-03-01") },
);

const slugs = (liste: QuestionCandidate[]) => liste.map((c) => c.slug);

describe("choisirQuestionsLiees", () => {
  it("masque les questions hors thème, même dans la même catégorie", () => {
    const horsTheme = [
      candidat(
        "embeddinggemma",
        "EmbeddingGemma : un modèle d'embedding pour l'IA en entreprise",
        "Qu'est-ce qu'EmbeddingGemma ?",
      ),
      candidat(
        "google-cloud-modernize",
        "Google Cloud Modernize : migrer ses applications",
        "Que fait Google Cloud Modernize ?",
      ),
      candidat("mcp-java-sdk", "MCP Java SDK : le guide 2026", "À quoi sert le MCP Java SDK ?"),
    ];
    expect(choisirQuestionsLiees(angers, horsTheme)).toEqual([]);
  });

  it("affiche les questions du même thème, la plus proche d'abord", () => {
    expect(slugs(choisirQuestionsLiees(angers, [facturation, relance]))).toEqual([
      "relance-devis",
      "automatiser-facturation",
    ]);
  });

  it("n'affiche rien si une seule question est retenue", () => {
    expect(choisirQuestionsLiees(angers, [facturation])).toEqual([]);
  });

  it("retire une question en double", () => {
    const doublon = candidat(
      "facturation-bis",
      "Automatiser la facturation : retour d'expérience",
      "PAR OÙ COMMENCER ?",
    );
    expect(slugs(choisirQuestionsLiees(angers, [facturation, doublon, relance]))).toEqual([
      "relance-devis",
      "automatiser-facturation",
    ]);
  });

  it("exclut Grenoble et les autres villes sur la page d'Angers", () => {
    const exclus = [
      candidat(
        "facturation-grenoble",
        "Automatiser la facturation et la relance",
        "Comment automatiser la facturation à Grenoble ?",
      ),
      candidat(
        "facturation-nantes",
        "Automatiser la facturation et la relance des devis",
        "Et les devis ?",
        { villes: ["nantes"] },
      ),
    ];
    expect(slugs(choisirQuestionsLiees(angers, [...exclus, facturation, relance]))).toEqual([
      "relance-devis",
      "automatiser-facturation",
    ]);
  });

  it("garde Grenoble sur la page de Grenoble", () => {
    const grenoble = {
      ...angers,
      titre: "IA à Grenoble : automatiser la facturation",
      villes: ["grenoble"],
    };
    const locale = candidat(
      "facturation-grenoble",
      "Automatiser la facturation",
      "Qui automatise la facturation à Grenoble ?",
      { villes: ["grenoble"] },
    );
    expect(slugs(choisirQuestionsLiees(grenoble, [locale, facturation]))).toContain(
      "facturation-grenoble",
    );
  });
});
