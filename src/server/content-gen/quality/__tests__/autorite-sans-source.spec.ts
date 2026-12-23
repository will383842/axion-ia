/**
 * AUD-L3 : autorité invoquée sans source = article retenu, même sans chiffre.
 */

import { describe, expect, it } from "vitest";
import { ALL_EXTERNAL_LINKS } from "@/data/external-links/master";
import { motifsAutorite } from "../../fact-check/autorites-sans-source";
import { extractClaims, extraireAffirmationsAutorite } from "../../fact-check/claims-extractor";
import { controlerFaitsAvantPublication } from "../faits-avant-publication";

const lien = `<a href="${ALL_EXTERNAL_LINKS[0]!.url}">source</a>`;
const INVENTEE =
  "Selon une étude récente de chercheurs européens, les PME qui adoptent l'IA fidélisent mieux leurs clients.";

const decider = (bodyHtml: string, extra: Record<string, unknown> = {}) =>
  controlerFaitsAvantPublication({
    contentType: "blog_article",
    output: { bodyHtml, directAnswer: "Une réponse simple.", faq: [], ...extra },
    inputPayload: {},
  });
const retenu = { action: "retenir", code: "autorite-sans-source" };

describe("affirmations d'autorité sans source", () => {
  it("retient l'étude inventée sans chiffre et cite la phrase", () => {
    const d = decider(`<p>Un texte.</p><p>${INVENTEE}</p>`);
    expect(d).toMatchObject(retenu);
    if (d.action === "retenir") expect(d.motif).toContain(INVENTEE);
  });

  it("retient une loi citée sans source, et la retient aussi dans la FAQ", () => {
    expect(decider("<p>La loi impose de former chaque salarié à l'IA.</p>")).toMatchObject(retenu);
    expect(
      decider("<p>Texte.</p>", { faq: [{ question: "Et ?", answer: "Le RGPD l'interdit." }] }),
    ).toMatchObject(retenu);
  });

  it("laisse passer la même phrase avec une source du catalogue dans le paragraphe", () => {
    expect(decider(`<p>${INVENTEE} ${lien}</p>`).action).toBe("publier");
  });

  it("une référence nommée est couverte par une source de l'article sur son domaine", () => {
    const corps = "<p>Le RGPD encadre les données de vos clients.</p>";
    expect(decider(corps).action).toBe("retenir");
    expect(
      decider(corps, { sourcesFactCheck: [{ url: "https://www.cnil.fr/fr/rgpd" }] }).action,
    ).toBe("publier");
    // La source sur le RGPD ne couvre pas une étude inventée.
    expect(
      decider("<p>Selon une étude, le RGPD rassure.</p>", {
        sourcesFactCheck: [{ url: "https://www.cnil.fr/fr/rgpd" }],
      }),
    ).toMatchObject(retenu);
  });

  it.each([
    "Selon vos besoins, nous adaptons la formation.",
    "Le rapport qualité-prix compte, selon vous et d'après votre équipe.",
    "Par rapport à l'an passé, l'outil rédige le rapport mensuel qui indique les écarts.",
    "Une étude de cas montre la méthode.",
    "Nos experts et votre expert-comptable vous recommandent d'avancer par étapes.",
    "Le règlement des factures et le règlement intérieur restent les vôtres.",
    "Que change le RGPD ?",
  ])("phrase ordinaire : %s", (phrase) => {
    expect(motifsAutorite(phrase)).toEqual([]);
    expect(decider(`<p>${phrase}</p>`).action).toBe("publier");
  });

  it.each([
    INVENTEE,
    "Des études montrent que les équipes gagnent en confort.",
    "Les experts estiment que le mouvement s'accélère.",
    "D'après McKinsey, la tendance est nette.",
    "Une enquête publiée cet été va dans ce sens.",
    "Le décret précise les obligations.",
    "Ce règlement européen change la donne.",
    "L'AI Act s'applique aux outils de recrutement.",
    "La CNIL a pris position.",
    "L'INSEE le confirme.",
    "La Commission européenne encourage cette voie.",
  ])("détecte : %s", (phrase) => {
    expect(motifsAutorite(phrase).length).toBeGreaterThan(0);
  });

  it("n'ajoute rien à l'extraction payante (aucun appel de plus)", () => {
    const texte = "La CNIL a pris position. Le décret précise les obligations.";
    expect(extractClaims(texte)).toEqual([]);
    expect(extraireAffirmationsAutorite(texte)).toHaveLength(2);
  });
});
