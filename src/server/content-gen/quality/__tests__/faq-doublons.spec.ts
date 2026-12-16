/**
 * Tests : anti-doublons des questions de FAQ (module pur).
 */

import { describe, expect, it } from "vitest";
import {
  doublonsDeFaq,
  indexerFaq,
  normaliserQuestionFaq,
  questionsDeSectionFaq,
  questionsDuTheme,
  QUESTION_LONGUEUR_MAX,
  QUESTIONS_THEME_MAX,
  type QuestionPrise,
} from "../faq-doublons";

const index = (...articles: Parameters<typeof indexerFaq>[1][]) => {
  const prises = new Map<string, QuestionPrise>();
  for (const a of articles) indexerFaq(prises, a);
  return prises;
};

describe("normaliserQuestionFaq", () => {
  it("unifie casse, accents, apostrophes et ponctuation finale", () => {
    expect(normaliserQuestionFaq("Qu’est-ce que l’AI Act ?")).toBe(
      normaliserQuestionFaq("qu'est-ce que l'ai act"),
    );
    expect(normaliserQuestionFaq("1. Quelle durée prévoir&nbsp;?")).toBe("quelle duree prevoir");
  });
});

describe("questions déjà prises", () => {
  const prises = index(
    {
      slug: "par-json",
      faqJson: [{ question: "Combien de temps dure un audit ?", answer: "Deux jours." }],
      html: "<p>x</p>",
    },
    {
      slug: "par-corps",
      faqJson: null,
      html: "<h2>Questions fréquentes</h2><h3>Qui doit participer ?</h3><p>La direction.</p><h2>Suite</h2><h3>Hors FAQ ?</h3>",
    },
  );

  it("refuse une question de faqJson ou du corps d'un autre article, en nommant le slug", () => {
    const motifs = doublonsDeFaq(
      ["combien de temps dure un audit", "Qui doit participer ?", "Question neuve ?"],
      prises,
    );
    expect(motifs).toHaveLength(2);
    expect(motifs[0]).toContain("par-json");
    expect(motifs[1]).toContain("Qui doit participer ?");
    expect(motifs[1]).toContain("par-corps");
  });

  it("ne prend pas les titres hors de la section FAQ", () => {
    expect(doublonsDeFaq(["Hors FAQ ?"], prises)).toEqual([]);
    expect(questionsDeSectionFaq("<h2>Autre</h2><h3>Titre ?</h3>")).toEqual([]);
  });

  it("liste du thème : seulement les proches, bornée en nombre et en longueur", () => {
    expect(questionsDuTheme("Audit de conformité", prises)).toEqual([
      "Combien de temps dure un audit ?",
    ]);
    const beaucoup = index({
      slug: "s",
      faqJson: Array.from({ length: 100 }, (_, i) => ({
        question: `Audit ${i} ${"x".repeat(300)} ?`,
        answer: "Réponse.",
      })),
      html: "",
    });
    const liste = questionsDuTheme("Audit", beaucoup);
    expect(liste).toHaveLength(QUESTIONS_THEME_MAX);
    expect(liste.every((q) => q.length <= QUESTION_LONGUEUR_MAX)).toBe(true);
  });
});
