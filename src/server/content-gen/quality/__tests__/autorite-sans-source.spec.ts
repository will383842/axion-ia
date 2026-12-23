/**
 * AUD-L3 : autorité invoquée sans source = article retenu, même sans chiffre.
 */

import { describe, expect, it } from "vitest";
import { ALL_EXTERNAL_LINKS } from "@/data/external-links/master";
import { couverteParLesSources, motifsAutorite } from "../../fact-check/autorites-sans-source";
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

describe("AUD-L3b : motifs affinés", () => {
  const detecte = (phrase: string): void => {
    expect(motifsAutorite(phrase).length).toBeGreaterThan(0);
    expect(decider(`<p>${phrase}</p>`)).toMatchObject(retenu);
  };
  const ignore = (phrase: string): void => {
    expect(motifsAutorite(phrase)).toEqual([]);
    expect(decider(`<p>${phrase}</p>`).action).toBe("publier");
  };

  it.each([
    "Depuis la loi Avenir, chaque employeur doit former ses salariés.",
    "En vertu du décret, les entreprises sont tenues de tenir un registre.",
    "En application du règlement, vous devez informer vos clients.",
    "Conformément au RGPD, les associations doivent désigner un contact.",
    "Depuis l'AI Act, il faut documenter chaque outil.",
    "Texte. Conformément à la loi, chaque salarié devra être formé.",
  ])("texte en ouverture avec obligation : %s", detecte);

  it.each([
    "Conformément au RGPD, nous supprimons vos fichiers sur simple demande.",
    "Depuis la loi, les usages ont bougé.",
    "En vertu du règlement intérieur, chaque membre doit badger.",
    "Votre équipe doit relire le RGPD.",
  ])("texte en ouverture sans obligation : %s", ignore);

  it("l'ouverture est couverte par une source officielle", () => {
    const phrase = "En vertu du décret, chaque employeur doit tenir ce suivi.";
    expect(
      couverteParLesSources(motifsAutorite(phrase), ["https://www.legifrance.gouv.fr/x"]),
    ).toBe(true);
  });

  it.each([
    "La loi punit cet oubli.",
    "Le décret fixe un seuil.",
    "La loi, adoptée cet été, crée une obligation.",
    "Le RGPD établit ce principe.",
    "La loi permet ce suivi.",
    "L'AI Act entre en vigueur par étapes.",
  ])("verbe ajouté : %s", detecte);

  it.each([
    "Notre audit RGPD est proposé à prix fixe.",
    "Avec le RGPD en tête, notre outil permet de classer vos dossiers.",
    "Cet outil vous permet de gagner du temps.",
  ])("verbe ajouté hors du texte : %s", ignore);

  it.each([
    "Un assistant conforme au RGPD vous rappelle vos rendez-vous.",
    "Des outils conformes au RGPD confirment chaque rendez-vous.",
    "Une démarche conforme à la loi encourage vos équipes.",
    "Un logiciel conforme à l'AI Act publie vos annonces.",
    "Une solution conforme au RGPD permet de relancer vos clients.",
  ])("conforme à : simple mention : %s", ignore);

  it.each([
    "Être conforme au RGPD est obligatoire.",
    "Restez conforme à la loi, qui impose ce registre.",
    "La loi oblige à être conforme au RGPD.",
    "Un outil conforme au RGPD ne suffit pas : le RGPD impose aussi un registre.",
  ])("conforme à, avec affirmation sur le texte : %s", detecte);

  it.each(["Selon Loic Martin, la tendance est nette.", "Selon Codeur Mag, tout change."])(
    "nom propre qui commence comme un mot de droit : %s",
    (phrase) => {
      expect(motifsAutorite(phrase).map((m) => m.nom)).toContain("selon-nom-propre");
    },
  );

  it.each([
    "Selon le Code du travail, ce suivi existe.",
    "Selon Code du travail, ce suivi existe.",
    "Selon la Loi, ce suivi existe.",
  ])("texte de droit, pas un nom propre : %s", (phrase) => {
    expect(motifsAutorite(phrase).map((m) => m.nom)).not.toContain("selon-nom-propre");
  });

  it.each([
    "Notre récente étude révèle un changement.",
    "Notre dernière enquête montre un changement.",
    "Nos études montrent un changement.",
  ])("étude maison sans source : %s", detecte);

  it.each(["Nos études de cas montrent la méthode.", "Nos rapports indiquent les écarts."])(
    "prestation maison : %s",
    ignore,
  );

  it.each([
    "le RGPD et la loi ",
    "Nos études de ",
    "conforme au RGPD et ",
    "Depuis la loi, ",
    "a ",
    " ",
    ", ",
  ])("répond vite sur 20000 caractères de « %s »", (motif) => {
    const paragraphe = motif.repeat(Math.ceil(20000 / motif.length));
    const debut = performance.now();
    motifsAutorite(paragraphe);
    expect(performance.now() - debut).toBeLessThan(1000);
  });
});
