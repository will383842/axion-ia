/** Train 17 : gains justes, questions répondues, affirmations prouvées. Textes inventés. */
import { describe, expect, it } from "vitest";
import { marquerBlocsExemple } from "../fact-check/blocs-exemple";
import { SYSTEM_EDITEUR } from "./roles/editeur-forme";
import { SYSTEM_EXPERT } from "./roles/expert-critique";
import { affirmeSurAutrui, estVerifiable } from "./roles/phrases-verifiables";
import { SYSTEM_VERIFICATEUR } from "./roles/verificateur-faits";
import {
  noterAmputationDeSection,
  noterAmputations,
  questionsSansReponse,
  questionsVideesParRetrait,
  retirerSansReponse,
  type Amputations,
} from "./roles/question-sans-reponse";
import { buildToc } from "@/lib/knowledge/article-enrich";
import { PROMPT_REDACTEUR_SYSTEME, segmenter } from "./roles/redacteur";
import { SYSTEM_STRATEG } from "./roles/strateg-brief";

// ── A. Les colonnes nomment ce qui change vraiment ──────────────────────────────────────────────

describe("A. consignes : un gain n'est pas attribué à l'IA à tort", () => {
  it.each([
    "nommées d'après ce qui change VRAIMENT",
    "« sans règle » et « avec règle »",
    "« prix actuel » et « prix relevé »",
    "« saisie à la main » et « saisie préparée par l'IA »",
    "« avec l'IA » seulement pour ce que l'outil fait lui-même",
    "le paragraphe d'hypothèses la nomme",
    "« valeur du temps », jamais un coût économisé",
  ])("rédacteur : %s", (consigne) => {
    expect(PROMPT_REDACTEUR_SYSTEME).toContain(consigne);
  });

  it("stratège : mêmes libellés libres", () => {
    expect(SYSTEM_STRATEG).toContain("nommées d'après ce qui change vraiment");
    expect(SYSTEM_STRATEG).toContain("« avec l'IA » seulement pour ce que l'outil fait lui-même");
    expect(SYSTEM_STRATEG).toContain("« valeur du temps »");
    expect(SYSTEM_STRATEG).not.toContain("sans l'IA (départ) et avec l'IA (proposé)");
  });
});

describe("A. les contrôles du tableau acceptent des libellés de colonne libres", () => {
  const exemple = (a: string, b: string, ligne: string) =>
    `<p>Hypothèses de calcul : 40 dossiers par mois, 300 € de départ.</p><table><tr><th>Poste</th><th>${a}</th><th>${b}</th></tr><tr><td>${ligne}</td><td>300 €</td><td>540 €</td></tr></table><p>Dans cet exemple, la ligne « ${ligne} » donne 540 € dans la colonne « ${b} », contre 300 € dans la colonne « ${a} ».</p>`;

  it.each([
    ["Sans règle", "Avec règle", "Marge"],
    ["Prix actuel", "Prix relevé", "Marge"],
    ["Saisie à la main", "Saisie préparée par l'IA", "Valeur du temps"],
  ])("« %s » / « %s »", (a, b, ligne) => {
    const marques = marquerBlocsExemple(segmenter(exemple(a, b, ligne)));
    expect(marques.at(-1)).toBe(true);
  });
});

// ── B. Une phrase de lecture utile sous le tableau ──────────────────────────────────────────────

const TABLEAU_B =
  "<p>Hypothèses de calcul : 40 dossiers par mois, 6 € de stock oublié par dossier.</p><table><tr><th>Poste</th><th>Sans règle</th><th>Avec règle</th></tr><tr><td>Marge</td><td>300 €</td><td>540 €</td></tr></table>";
const admise = (phrase: string, tableau = TABLEAU_B) =>
  marquerBlocsExemple(segmenter(`${tableau}<p>${phrase}</p>`)).at(-1);

describe("B. phrase de lecture sous le tableau", () => {
  it.each([
    "L'écart de 240 € vient de la nouvelle règle : 40 dossiers à 6 € chacun.",
    "L'écart de marge de 240 € vient de 40 dossiers à 6 € chacun.",
    "L'écart de 240 € représente 6 € par dossier.",
    "Il reste à vérifier les 40 dossiers avant de retenir les 540 € de la colonne « Avec règle ».",
  ])("admise : %s", (phrase) => {
    expect(admise(phrase)).toBe(true);
  });

  it("admise : la colonne de l'outil est citée entre guillemets", () => {
    const tableau = TABLEAU_B.replace("Avec règle", "Saisie préparée par l'IA");
    expect(
      admise(
        "Dans la colonne « Saisie préparée par l'IA », l'écart de 240 € vient des 40 dossiers.",
        tableau,
      ),
    ).toBe(true);
  });

  it.each([
    "L'écart de 250 € vient de la nouvelle règle : 40 dossiers à 6 € chacun.",
    "L'écart de 240 € vient de 40 dossiers à 7 € chacun.",
    "L'écart de 240 € représente 9 € par dossier.",
    "La marge atteint 999 € et il reste à la vérifier.",
    "L'écart de 240 € vient des 40 dossiers, selon une étude.",
    "Chez Durand, l'écart de 240 € vient des 40 dossiers.",
    "L'écart de 240 € vient de Martine et des 40 dossiers.",
    "L'écart de 240 € vient des 40 dossiers, résultat garanti.",
    "Vous gagnez l'écart de 240 € sur les 40 dossiers.",
    "Avec notre audit à 240 €, l'écart vient des 40 dossiers.",
    "L'écart de 240 € vient de l'IA sur les 40 dossiers.",
    "L'écart de 240 € vient d'une hausse de 80 % sur les 40 dossiers.",
  ])("refusée : %s", (phrase) => {
    expect(admise(phrase)).toBe(false);
  });

  it("la consigne demande une lecture utile, avec le modèle en repli", () => {
    expect(PROMPT_REDACTEUR_SYSTEME).toContain("d'où vient l'écart");
    expect(PROMPT_REDACTEUR_SYSTEME).toContain("quotient arrondi");
    expect(PROMPT_REDACTEUR_SYSTEME).toContain(
      "« Dans cet exemple, la ligne « LIGNE » donne MONTANT",
    );
  });
});

// ── C. Question sans réponse ────────────────────────────────────────────────────────────────────

const Q = "Faut-il recalculer son seuil de rentabilité chaque année ?";
const RESTE = "<p>Le dirigeant valide chaque hypothèse avant de décider.</p>";
const section = (titre: string, corps: string) => `<h2>${titre}</h2>${corps}`;
const PLEINE = "<p>Première réponse. Seconde précision utile.</p>";
const art = (sections: string[], faq: Array<{ question: string; answer: string }> = []) => ({
  directAnswer: "Réponse.",
  bodyHtml: sections.join(""),
  faq,
  h1DansSortieBrute: false,
});

describe("C. détection d'une question restée sans réponse", () => {
  it.each([
    ["cas réel : une phrase sans mot commun", RESTE],
    ["aucune phrase", "<p></p>"],
  ])("%s", (_nom, corps) => {
    expect(questionsSansReponse(art([section(Q, corps)]))).toEqual([
      expect.objectContaining({ lieu: "h2", rang: 0, question: Q }),
    ]);
  });

  it.each([
    ["deux phrases", PLEINE],
    ["réponse par oui ou non", "<p>Oui, dès que vos charges bougent.</p>"],
    ["un mot de la question", "<p>Le seuil bouge avec vos charges.</p>"],
    ["un nombre", "<p>Une fois tous les 12 mois suffit.</p>"],
    ["une liste", "<ul><li>Vos charges.</li></ul>"],
    ["un renvoi lié", "<p><a href='/fr/guide'>Notre guide</a>.</p>"],
  ])("au doute, garde : %s", (_nom, corps) => {
    expect(questionsSansReponse(art([section(Q, corps)]))).toEqual([]);
  });

  it("un intertitre qui n'est pas une question n'est pas jugé", () => {
    expect(questionsSansReponse(art([section("Vos chiffres", RESTE)]))).toEqual([]);
  });

  it("FAQ : même critère", () => {
    const faq = [{ question: Q, answer: "Le dirigeant valide chaque hypothèse avant de décider." }];
    expect(questionsSansReponse(art([], faq))).toEqual([
      expect.objectContaining({ lieu: "faq", rang: 0 }),
    ]);
  });
});

describe("C. retrait quand le minimum reste tenu", () => {
  const pleines = ["Quoi ?", "Quand ?", "Comment ?"].map((t) => section(t, PLEINE));

  it("retire la section", () => {
    const a = art([pleines[0]!, section(Q, RESTE), pleines[1]!, pleines[2]!]);
    const r = retirerSansReponse(a, questionsSansReponse(a), { h2Min: 3, faqMin: 5 });
    expect(r.sectionsRetirees).toEqual([1]);
    expect(r.article.bodyHtml).toBe(pleines.join(""));
    expect(r.gardees).toEqual([]);
  });

  it("sous le minimum de H2 : gardée et signalée", () => {
    const a = art([pleines[0]!, section(Q, RESTE), pleines[1]!]);
    const r = retirerSansReponse(a, questionsSansReponse(a), { h2Min: 3, faqMin: 5 });
    expect(r.article).toEqual(a);
    expect(r.gardees).toHaveLength(1);
  });

  it("section qui porte un apport : gardée et signalée", () => {
    const a = art([section(Q, `<!--apport:C-->${RESTE}<!--/apport-->`), ...pleines]);
    const r = retirerSansReponse(a, questionsSansReponse(a), { h2Min: 3, faqMin: 5 });
    expect(r.sectionsRetirees).toEqual([]);
    expect(r.gardees).toHaveLength(1);
  });

  it("FAQ : question retirée si le minimum reste tenu", () => {
    const bonnes = Array.from({ length: 5 }, (_, i) => ({
      question: `Question ${i} ?`,
      answer: "Une réponse. Et sa précision.",
    }));
    const a = art(
      [],
      [...bonnes, { question: Q, answer: "Le dirigeant valide chaque hypothèse." }],
    );
    const r = retirerSansReponse(a, questionsSansReponse(a), { h2Min: 3, faqMin: 5 });
    expect(r.article.faq).toEqual(bonnes);
  });
});

// ── D. Affirmation non prouvée sur autrui ou sur nos pages ──────────────────────────────────────

describe("D. généralité sur des tiers ou sur nos pages : à prouver", () => {
  it.each([
    "Les chiffres des éditeurs oublient ces deux retraits.",
    "Nos cas de marge réelle montrent ce type d'écart.",
    "Les guides s'arrêtent quand les deux soldes sont égaux.",
    "La plupart des simulateurs ignorent le stock.",
  ])("vérifiable : %s", (phrase) => {
    expect(estVerifiable(phrase)).toBe(true);
  });

  it.each([
    "Comparez votre calcul avec le guide de votre éditeur.",
    "Vos éditeurs de logiciel répondent à cette question.",
    "Les articles s'appliquent avec ou sans contrat écrit.",
    "Notez chaque cas dans un tableau.",
    "Faut-il croire les guides ?",
  ])("conseil ou renvoi, pas une affirmation sur autrui : %s", (phrase) => {
    expect(affirmeSurAutrui(phrase)).toBe(false);
  });

  it.each([
    ["rédacteur", PROMPT_REDACTEUR_SYSTEME],
    ["éditeur", SYSTEM_EDITEUR],
    ["expert", SYSTEM_EXPERT],
  ])("consigne : %s", (_role, consigne) => {
    expect(consigne).toContain("aucune généralité critique sur des tiers");
    expect(consigne).toContain("« exemple type », jamais « cas réel »");
  });

  it("consigne du vérificateur : ces phrases se prouvent", () => {
    expect(SYSTEM_VERIFICATEUR).toContain("généralité sur des tiers");
    expect(SYSTEM_VERIFICATEUR).toContain("« nos cas »");
  });
});

// ── Relecture : motifs de D et consignes de l'exemple ───────────────────────────────────────────

describe("relecture : D ne prend que les vraies généralités sur autrui", () => {
  it.each([
    "Les sites de production tournent en deux équipes.",
    "Les sites industriels ferment en août.",
    "Voir nos exemples.",
    "Consultez nos cas par métier.",
  ])("laissée : %s", (phrase) => {
    expect(affirmeSurAutrui(phrase)).toBe(false);
  });

  it.each([
    "Beaucoup d'éditeurs oublient le stock.",
    "Beaucoup d’éditeurs oublient le stock.",
    "De nombreux prestataires oublient ce coût.",
    "Les sites oublient ce coût.",
    "Les sites d'éditeurs oublient ce coût.",
    "Voyez nos exemples : ils prouvent cet écart.",
  ])("à prouver : %s", (phrase) => {
    expect(affirmeSurAutrui(phrase)).toBe(true);
  });
});

describe("relecture : l'exemple ne ressemble pas à une prestation de la maison", () => {
  it.each([
    ["rédacteur", PROMPT_REDACTEUR_SYSTEME],
    ["stratège", SYSTEM_STRATEG],
  ])("%s", (_role, consigne) => {
    for (const mot of [
      "mise en place",
      "automatisation",
      "offre",
      "formation",
      "accompagnement",
      "demi-journée",
    ]) {
      expect(consigne).toContain(`« ${mot} »`);
    }
    expect(consigne).toContain("« coût de démarrage »");
    expect(consigne).toContain("Aucun montant de l'exemple n'est égal à un tarif de la maison.");
  });

  it("les formes de lecture montrées au rédacteur sont celles que le contrôle admet", () => {
    expect(PROMPT_REDACTEUR_SYSTEME).toContain("N fois P donne EXACTEMENT X");
    expect(admise("L'écart de 240 € vient de 40 dossiers à 6 € chacun.")).toBe(true);
    expect(admise("L'écart de 240 € représente 6 € par dossier.")).toBe(true);
    expect(admise("Il reste à vérifier les 40 dossiers.")).toBe(true);
  });
});

describe("relecture : une section n'est jugée que si une phrase y a été retirée", () => {
  const QUAND = "Quand lancer la relance ?";
  const COURTE = "<p>Le lendemain de l'échéance, puis chaque semaine.</p>";
  const videes = (avant: ReturnType<typeof art>, apres: ReturnType<typeof art>) => {
    const registre: Amputations = new Map();
    noterAmputations(registre, avant, apres);
    return questionsVideesParRetrait(apres, registre).map((c) => c.question);
  };
  const longue = RESTE.replace("</p>", " Oui, à chaque clôture, car vos charges bougent.</p>");

  it("phrase retirée ailleurs : aucune réponse courte d'origine n'est touchée", () => {
    const apres = art([section(QUAND, COURTE), section(Q, RESTE), section("Quoi ?", PLEINE)]);
    const avant = art([
      section(QUAND, COURTE),
      section(Q, RESTE),
      section("Quoi ?", PLEINE.replace("</p>", " Soit 58 % des cas.</p>")),
    ]);
    expect(videes(avant, apres)).toEqual([]);
  });

  it("phrase retirée dans la section : elle n'a plus de réponse", () => {
    expect(videes(art([section(Q, longue)]), art([section(Q, RESTE)]))).toEqual([Q]);
  });

  it("phrase retirée dans la section, mais le reste répond à « Quand »", () => {
    const avant = art([section(QUAND, COURTE.replace("</p>", " Soit 58 % des cas.</p>"))]);
    expect(videes(avant, art([section(QUAND, COURTE)]))).toEqual([]);
  });

  it("« Quand » réduit à une phrase qui ne dit aucun moment", () => {
    const avant = art([
      section(QUAND, COURTE.replace("</p>", " Le dirigeant valide le texte.</p>")),
    ]);
    const apres = art([section(QUAND, "<p>Le dirigeant valide le texte.</p>")]);
    expect(videes(avant, apres)).toEqual([QUAND]);
  });

  it("phrase revenue depuis : la section n'est plus jugée", () => {
    const registre: Amputations = new Map();
    noterAmputations(registre, art([section(Q, longue)]), art([section(Q, RESTE)]));
    expect(questionsVideesParRetrait(art([section(Q, longue)]), registre)).toEqual([]);
  });

  it("FAQ : même règle, question par question", () => {
    const court = { question: QUAND, answer: "Le lendemain de l'échéance, puis chaque semaine." };
    const pleine = { question: Q, answer: longue.replace(/<\/?p>/g, "") };
    const vide = { question: Q, answer: RESTE.replace(/<\/?p>/g, "") };
    expect(videes(art([], [court, pleine]), art([], [court, vide]))).toEqual([Q]);
  });

  it("reprise : l'avis « phrase retirée » désigne sa section", () => {
    const registre: Amputations = new Map();
    const a = art([section(QUAND, COURTE), section(Q, RESTE)]);
    noterAmputationDeSection(registre, a, 1, "Oui, à chaque clôture.");
    expect(questionsVideesParRetrait(a, registre).map((c) => c.question)).toEqual([Q]);
  });
});

describe("relecture : sommaire et ancres après le retrait d'une section", () => {
  const ANCRE = "faut-il-recalculer-son-seuil-de-rentabilite-chaque-annee";
  const pleines = ["Quoi noter ?", "Quand compter ?", "Comment décider ?"];
  const sommaire = `<ul><li><a href="#quoi-noter">Quoi noter ?</a></li><li><a href="#${ANCRE}">${Q}</a></li></ul>`;
  const a = {
    ...art([
      sommaire + section(pleines[0]!, `<p>Un début. Voir <a href="#${ANCRE}">le seuil</a>.</p>`),
      section(Q, RESTE),
      ...pleines.slice(1).map((t) => section(t, PLEINE)),
    ]),
    directAnswer: `Réponse, <a href='#${ANCRE}'>plus bas</a>.`,
  };
  const r = retirerSansReponse(a, questionsSansReponse(a), { h2Min: 3, faqMin: 5 });

  it("le sommaire de la page ne nomme plus la question", () => {
    expect(r.sectionsRetirees).toEqual([1]);
    expect(buildToc(r.article.bodyHtml).toc.map((t) => t.text)).toEqual(pleines);
  });

  it("aucun lien ne mène à l'ancre disparue, les autres restent", () => {
    expect(JSON.stringify(r.article)).not.toContain(ANCRE);
    expect(r.article.bodyHtml).toContain(
      `<ul><li><a href="#quoi-noter">Quoi noter ?</a></li></ul>`,
    );
    expect(r.article.bodyHtml).toContain("Voir le seuil.");
    expect(r.article.directAnswer).toBe("Réponse, plus bas.");
  });
});
