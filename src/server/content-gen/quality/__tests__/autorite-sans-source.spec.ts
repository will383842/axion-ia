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

describe("AUD-L3b : seul le fond grave retient", () => {
  const avecSources = (url: string) => ({ sourcesFactCheck: [{ url }] });

  it.each([
    "https://www.cnil.fr/fr/rgpd-de-quoi-parle-t-on",
    "https://eur-lex.europa.eu/eli/reg/2016/679/oj",
    "https://www.legifrance.gouv.fr/loda/id/x",
  ])("le règlement général sur la protection des données est couvert par %s", (url) => {
    const corps =
      "<p>Le règlement général sur la protection des données impose un registre des traitements.</p>";
    expect(decider(corps).action).toBe("retenir");
    expect(decider(corps, avecSources(url)).action).toBe("publier");
  });

  it.each([
    ["La loi impose ce suivi.", "https://www.service-public.fr/x"],
    ["Le décret précise les obligations.", "https://travail-emploi.gouv.fr/x"],
    ["Selon le RGPD, ce registre est obligatoire.", "https://www.cnil.fr/fr/x"],
  ])("texte couvert par une source officielle : %s", (phrase, url) => {
    expect(decider(`<p>${phrase}</p>`, avecSources(url)).action).toBe("publier");
  });

  it("ignore le titre, la méta de titre et les intertitres", () => {
    const d = decider("<h2>Ce que dit la loi sur l'IA</h2><p>Texte.</p>", {
      title: "Ce que dit la loi sur l'IA",
      metaTitle: "Ce que dit la loi sur l'IA",
    });
    expect(d.action).toBe("publier");
  });

  it("accepte un champ si un paragraphe sourcé du corps porte le même motif", () => {
    const corps = `<p>La loi impose ce suivi. ${lien}</p>`;
    const extra = {
      metaDescription: "Ce que la loi impose aux entreprises.",
      faq: [{ question: "Que dit la loi ?", answer: "La loi oblige à tenir ce suivi." }],
    };
    expect(decider(corps, extra).action).toBe("publier");
    expect(decider("<p>Texte.</p>", extra)).toMatchObject(retenu);
    // Un autre motif n'est pas couvert.
    expect(
      decider(corps, { faq: [{ question: "?", answer: "Des études montrent un gain." }] }),
    ).toMatchObject(retenu);
  });

  it.each([
    "Notre outil est conforme au RGPD.",
    "La démarche reste conforme à la loi.",
    "Contactez Bpifrance.",
    "Vous pouvez demander une estimation à Bpifrance.",
    "Selon vos choix, l'outil reste conforme au RGPD.",
    "Relisez vos dernières enquêtes de satisfaction.",
    "Analysez vos dernières enquêtes.",
    "Partagez nos nouveaux rapports publiés chaque mois.",
    "Selon Williams, il faut commencer petit.",
  ])("simple mention : %s", (phrase) => {
    expect(motifsAutorite(phrase)).toEqual([]);
    expect(decider(`<p>${phrase}</p>`).action).toBe("publier");
  });

  it.each([
    "L'étude montre un gain de confort.",
    "Le baromètre révèle une hausse.",
    "Il est prouvé que cette méthode fidélise.",
    "Une récente enquête va dans ce sens.",
    "Le RGPD oblige à informer vos clients.",
    "La CNIL recommande de limiter la collecte.",
    "Bpifrance estime que le mouvement s'accélère.",
  ])("affirmation : %s", (phrase) => {
    expect(decider(`<p>${phrase}</p>`)).toMatchObject(retenu);
  });
});

describe("un champ n'est pas couvert par une AUTRE autorité sourcée dans le corps", () => {
  const faq = (answer: string) => ({ faq: [{ question: "?", answer }] });
  const mckinsey = `<p>Selon McKinsey, la tendance est nette. ${lien}</p>`;

  it("corps McKinsey sourcé : FAQ Gartner retenue, FAQ McKinsey publiée", () => {
    expect(decider(mckinsey, faq("Selon Gartner, tout change."))).toMatchObject(retenu);
    expect(decider(mckinsey, faq("Selon McKinsey, le mouvement continue.")).action).toBe("publier");
  });

  it("corps « Une étude montre » sourcé : « Des études montrent » en réponse directe retenu", () => {
    const corps = `<p>Une étude montre un gain de confort. ${lien}</p>`;
    expect(decider(corps, { directAnswer: "Des études montrent une hausse." })).toMatchObject(
      retenu,
    );
  });

  it.each(["Le dernier baromètre va dans ce sens.", "Etude récente : la tendance se confirme."])(
    "variante reconnue : %s",
    (phrase) => {
      expect(decider(`<p>${phrase}</p>`)).toMatchObject(retenu);
    },
  );

  it("« Selon le Code du travail » est un texte, couvert par une source officielle", () => {
    const corps = "<p>Selon le Code du travail, ce suivi existe.</p>";
    expect(decider(corps).action).toBe("retenir");
    expect(
      decider(corps, { sourcesFactCheck: [{ url: "https://www.legifrance.gouv.fr/x" }] }).action,
    ).toBe("publier");
  });
});
