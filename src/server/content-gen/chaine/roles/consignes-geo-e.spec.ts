/**
 * Fiche GEO-E (issue #4477) : les consignes des rôles de la chaîne éditoriale demandent un article
 * que les moteurs et les IA peuvent citer. CONSIGNES seulement : rien ici ne bloque une publication.
 */
import { describe, expect, it } from "vitest";
import { LISIBILITE_V2_PHRASE_LONGUE } from "../../quality/lisibilite-v2";
import { SYSTEM_EDITEUR } from "./editeur-forme";
import { PROMPT_REDACTEUR_SYSTEME } from "./redacteur";
import { SYSTEM_STRATEG } from "./strateg-brief";

describe("GEO-E · stratège", () => {
  it("demande des H2 formulés comme les vraies questions des dirigeants", () => {
    expect(SYSTEM_STRATEG).toMatch(/H2 formulés comme les vraies questions des dirigeants/);
    expect(SYSTEM_STRATEG).toMatch(/terminés par « \? »/);
  });

  it("prévoit une FAQ de 5 à 8 questions réelles, sans jamais en inventer", () => {
    expect(SYSTEM_STRATEG).toMatch(/faqPrevue[^\n]*5 à 8 questions/);
    expect(SYSTEM_STRATEG).toContain("N'invente AUCUNE question");
  });
});

describe("GEO-E · rédacteur", () => {
  it("demande une réponse directe dès les 1 à 2 premières phrases sous chaque H2, dans la longueur déjà contrôlée", () => {
    expect(PROMPT_REDACTEUR_SYSTEME).toMatch(
      /Sous chaque H2[^\n]*<p data-aeo="answer">[^\n]*1 à 2 premières phrases[^\n]*40 à 60 mots/,
    );
    // 40 à 60 mots en 1 à 2 phrases seulement contredirait « phrases courtes » (longue : plus de 30 mots).
    expect(PROMPT_REDACTEUR_SYSTEME).toContain(
      `jamais plus de ${LISIBILITE_V2_PHRASE_LONGUE} mots`,
    );
  });

  it("demande une définition courte quand un terme technique apparaît", () => {
    expect(PROMPT_REDACTEUR_SYSTEME).toMatch(
      /terme technique[^\n]*première apparition[^\n]*définition courte/,
    );
  });

  it("demande une FAQ de 5 à 8 questions en fin d'article, tirée du seul brief", () => {
    expect(PROMPT_REDACTEUR_SYSTEME).toMatch(/FAQ[^\n]*fin d'article[^\n]*5 à 8 questions/);
    expect(PROMPT_REDACTEUR_SYSTEME).toContain("n'invente jamais une question");
  });
});

describe("GEO-E · éditeur de forme", () => {
  it("garde les titres en question, la réponse directe, les définitions et la FAQ", () => {
    expect(SYSTEM_EDITEUR).toMatch(/H2 en question reste une question/);
    expect(SYSTEM_EDITEUR).toMatch(/réponse directe dès les 1 à 2 premières phrases/);
    expect(SYSTEM_EDITEUR).toMatch(/définitions[^\n]*FAQ/);
  });
});
