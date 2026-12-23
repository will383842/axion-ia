import { describe, expect, it } from "vitest";

import { choisirQuestionsLiees, lireVilles, type QuestionCandidate } from "../questions-liees";

const angers = {
  slug: "ia-angers-facturation",
  titre: "IA à Angers : automatiser la facturation et la relance des devis",
  categorieId: "cat-1",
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

  const avecLesBons = (exclu: QuestionCandidate) =>
    slugs(choisirQuestionsLiees(angers, [exclu, facturation, relance]));
  const bons = ["relance-devis", "automatiser-facturation"];
  const titre = "Automatiser la facturation et la relance des devis";

  it("exclut sur Angers une question « … à Lyon ? »", () => {
    const lyon = candidat("lyon", titre, "Comment relancer ses devis à Lyon ?");
    expect(avecLesBons(lyon)).toEqual(bons);
  });

  it("exclut une autre ville écrite dans le titre du candidat, accents compris ou non", () => {
    for (const ville of ["à Saint-Etienne", "au Mans", "à Aix-en-Provence"]) {
      const autre = candidat("autre", `${titre} ${ville}`, "Et les devis ?");
      expect(avecLesBons(autre)).toEqual(bons);
    }
  });

  it("ne prend pas un mot sans majuscule pour une ville", () => {
    const tours = candidat("tours", `${titre} en trois tours`, "Et les devis ?");
    expect(avecLesBons(tours)).toContain("tours");
  });

  it("« grenoblois(es) » n'est plus une ville réservée, et Grenoble suit la règle commune des villes", () => {
    for (const mot of ["pour un cabinet grenoblois", "pour les PME grenobloises"]) {
      const lu = lireVilles(`Comment relancer ses devis ${mot} ?`);
      expect([...lu.villes]).toEqual([]);
      expect(lu.reste).toMatch(/grenobl/i);
    }
    expect([...lireVilles("Comment relancer ses devis à Grenoble ?").villes]).toEqual(["grenoble"]);
  });

  it("garde Grenoble sur la page dont le titre est Grenoble", () => {
    const page = { ...angers, titre: "IA à Grenoble : automatiser la facturation" };
    const local = candidat(
      "facturation-grenoble",
      "Automatiser la facturation",
      "Qui automatise la facturation à Grenoble ?",
    );
    expect(slugs(choisirQuestionsLiees(page, [local, facturation]))).toContain(
      "facturation-grenoble",
    );
  });

  it("page sans ville : seuls les candidats sans ville", () => {
    const page = { ...angers, titre: "Automatiser la facturation et la relance des devis" };
    const surAngers = candidat("angers", titre, "Et à Angers ?");
    expect(slugs(choisirQuestionsLiees(page, [surAngers, facturation, relance]))).toEqual(bons);
  });

  it("le nom de la ville ne compte pas comme mot de thème", () => {
    const page = { ...angers, titre: "IA à Angers" };
    const memeVille = [
      candidat("angers-un", "IA à Angers", "Que fait un consultant ?"),
      candidat("angers-deux", "IA à Angers : former ses équipes", "Par où démarrer ?"),
    ];
    expect(choisirQuestionsLiees(page, memeVille)).toEqual([]);
  });
});
