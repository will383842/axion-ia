import { describe, expect, it } from "vitest";

import { jargonNonTolere, trouverJargon } from "../jargon";

const termes = (texte: string): string[] => trouverJargon(texte).map((o) => o.terme);

describe("détecteur de jargon", () => {
  it.each([
    ["Automatisation des tâches", "automatisation"],
    ["Nous automatisons vos saisies", "automatiser"],
    ["Intégration à vos outils", "intégration"],
    ["Un agent IA répond", "agent IA"],
    ["Estimation du ROI", "ROI"],
    ["Quick wins", "quick win"],
    ["Vos processus métiers", "processus métier"],
    ["Un cas d’usage", "cas d'usage"],
    ["Transformation numérique", "transformation digitale ou numérique"],
    ["Notre IA générative", "IA générative"],
    ["Une solution no-code", "no-code"],
    ["Sans chamboulement", "chamboulement"],
    ["Un déploiement rapide", "déploiement"],
  ])("repère « %s »", (texte, terme) => {
    expect(termes(texte)).toContain(terme);
  });

  it.each([
    "Le roi de la galette",
    "Il lit le contrat intégralement",
    "Une dataviz claire",
    "Un geste automatique",
    "Capitaliser sur vos devis",
  ])("laisse passer « %s »", (texte) => {
    expect(termes(texte)).toEqual([]);
  });

  it("tolère un terme une seule fois, traduit aussitôt", () => {
    expect(jargonNonTolere(["Un chatbot (un assistant qui répond) aide l'équipe."])).toEqual([]);
    expect(jargonNonTolere(["Un chatbot, c’est-à-dire un assistant, aide."])).toEqual([]);
    expect(jargonNonTolere(["Un chatbot aide l'équipe."])).toHaveLength(1);
    expect(
      jargonNonTolere(["Un chatbot (un assistant).", "Le chatbot (le même) répond."]),
    ).toHaveLength(1);
  });
});
