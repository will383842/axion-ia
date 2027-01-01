import { describe, expect, it } from "vitest";
import { CompteurCout, type AppelModele } from "./commun";
import type { FaitSource } from "./collecteur-faits";
import {
  PROMPT_REDACTEUR_SYSTEME,
  decouperSections,
  redigerArticle,
  reecrireSections,
  type EntreeRedaction,
} from "./redacteur";
import type { StructureBrief } from "./strateg-brief";
import type { Brief } from "../../equipe/brief";

const mots = (n: number, base = "terme") =>
  Array.from({ length: n }, (_, i) => `${base}${i % 7}`).join(" ");

const brief: Brief = {
  motCle: "automatiser notes de frais",
  intention: "information",
  requetesSecondaires: [],
  champSemantique: [],
  entites: [],
  questions: [
    {
      question: "Comment automatiser les notes de frais dans une PME ?",
      origine: "plan-editorial",
      reference: "plan n° 12",
    },
    {
      question: "Quels justificatifs faut-il conserver ?",
      origine: "search-console",
      reference: "r1",
    },
    {
      question: "Combien de temps faut-il pour déployer ?",
      origine: "search-console",
      reference: "r2",
    },
    { question: "Quels outils choisir ?", origine: "search-console", reference: "r3" },
    { question: "Faut-il former les équipes ?", origine: "search-console", reference: "r4" },
  ],
  urlCible: "https://axion-ia.com/fr/blog/automatiser-notes-de-frais",
  cluster: "/fr/contact",
  type: "neuf",
};

const planHn = [
  {
    type: "informatif",
    intitule: "Quels frais peut-on automatiser en premier ?",
    question: null,
    blocAttendu: null,
  },
  {
    type: "informatif",
    intitule: "Quels justificatifs faut-il conserver ?",
    question: 1,
    blocAttendu: null,
  },
  {
    type: "informatif",
    intitule: "Combien de temps faut-il pour déployer ?",
    question: 2,
    blocAttendu: null,
  },
  {
    type: "informatif",
    intitule: "Comment former deux référents internes ?",
    question: null,
    blocAttendu: null,
  },
] as const;

const structure = {
  versionStructure: 1,
  intention: "informational",
  gabaritCible: "analyse",
  h1: "Comment automatiser les notes de frais dans une PME ?",
  lecteur: { profil: "pme", metier: "dirigeant" },
  angleUnique: "x",
  lacunesConcurrents: [],
  pagesLues: [],
  formatDominant: "analyse",
  ecartFormat: null,
  questionPrincipale: 0,
  questionsEcartees: [],
  faitsACollecter: [],
  planHn,
  faqPrevue: [1, 2, 3, 4],
  apportsReserves: [
    { type: "B", description: "x" },
    { type: "C", description: "y" },
  ],
  appelAction: "diagnostic",
  liensInternes: [],
  fourchetteMots: {
    min: 400,
    max: 1200,
    methode: "repli-gabarit",
    mediane: null,
    pagesRetenues: 0,
  },
} as unknown as StructureBrief;

const faits: FaitSource[] = [
  {
    enonce: "14 % des PME ont utilisé l'IA en 2025.",
    valeur: "14 %",
    extrait: "En 2025, 14 % des PME de 10 salariés ou plus ont utilisé l'IA",
    url: "https://www.insee.fr/fr/statistiques/1",
    editeur: "Insee",
    datePublication: "2026-03-10",
    confiance: "haute",
    texteReference: false,
  },
];

const section = (intitule: string, corps = mots(60)) =>
  `<h2>${intitule}</h2><p data-aeo="answer">${mots(45, "reponse")}</p><p>${corps}</p>`;

const corpsValide = () =>
  planHn
    .map((p, i) =>
      i === 1
        ? section(
            p.intitule,
            `En 2025, 14 % des PME ont utilisé l'IA (<a href="https://www.insee.fr/fr/statistiques/1">Insee</a>, 2026). ${mots(30)}`,
          )
        : section(p.intitule),
    )
    .join("\n");

const direct = `En 2025, 14 % des PME ont utilisé l'IA selon l'Insee. ${mots(36, "directe")}`;

const sortie = (o: Record<string, unknown> = {}) => ({
  directAnswer: direct,
  bodyHtml: corpsValide(),
  faq: [
    { question: "Quels outils choisir ?", answer: mots(40, "faq") },
    { question: "Faut-il former les équipes ?", answer: mots(40, "faq") },
    { question: "Quels justificatifs faut-il conserver ?", answer: mots(40, "faq") },
    { question: "Combien de temps faut-il pour déployer ?", answer: mots(40, "faq") },
  ],
  ...o,
});

const entree = (o: Partial<EntreeRedaction> = {}): EntreeRedaction => ({
  brief,
  structure,
  faits,
  maintenant: new Date("2026-11-27T10:00:00Z"),
  ...o,
});

const appelant =
  (o: Record<string, unknown> = {}): AppelModele =>
  async () => ({
    texte: JSON.stringify(sortie(o)),
    coutUsd: 0.2,
  });

describe("redigerArticle (R4)", () => {
  it("rend un article conforme sans problème", async () => {
    const r = await redigerArticle(entree(), appelant(), new CompteurCout());
    expect(r.verdict).toBe("redige");
    if (r.verdict !== "redige") return;
    expect(r.problemes).toEqual([]);
    expect(r.article.h1DansSortieBrute).toBe(false);
    expect(r.article.faq).toHaveLength(4);
  });

  it("retire un <h1>, garde le texte et lève le drapeau h1DansSortieBrute", async () => {
    const r = await redigerArticle(
      entree(),
      appelant({ bodyHtml: `<h1>Titre</h1>${corpsValide()}` }),
      new CompteurCout(),
    );
    if (r.verdict !== "redige") throw new Error("attendu redige");
    expect(r.article.h1DansSortieBrute).toBe(true);
    expect(r.article.bodyHtml).not.toMatch(/<h1/i);
    expect(r.article.bodyHtml).toContain("Titre");
  });

  it("signale un chiffre qui n'est pas dans le dossier de preuves", async () => {
    const r = await redigerArticle(
      entree(),
      appelant({
        bodyHtml: corpsValide() + `<p>Le marché pèse 37 % de croissance. ${mots(20)}</p>`,
      }),
      new CompteurCout(),
    );
    if (r.verdict !== "redige") throw new Error();
    expect(r.problemes.map((p) => p.probleme)).toContain("chiffre_hors_dossier");
  });

  it("signale un chiffre du dossier cité sans son lien source dans le même paragraphe", async () => {
    const sansLien = planHn
      .map((p) =>
        section(
          p.intitule,
          p.intitule.includes("justificatifs") ? `En 2025, 14 % des PME. ${mots(30)}` : mots(60),
        ),
      )
      .join("\n");
    const r = await redigerArticle(entree(), appelant({ bodyHtml: sansLien }), new CompteurCout());
    if (r.verdict !== "redige") throw new Error();
    expect(r.problemes.map((p) => p.probleme)).toContain("chiffre_sans_source");
  });

  it("laisse passer les petits décomptes (« 3 étapes ») et le Diagnostic de 45 minutes", async () => {
    const r = await redigerArticle(
      entree(),
      appelant({
        bodyHtml:
          corpsValide() +
          `<p>Voici 3 étapes, puis un Diagnostic IA gratuit de 45 minutes. ${mots(20)}</p>`,
      }),
      new CompteurCout(),
    );
    if (r.verdict !== "redige") throw new Error();
    expect(r.problemes.map((p) => p.probleme)).not.toContain("chiffre_hors_dossier");
  });

  it("vérifie l'appariement avec le plan : H2 manquant, permuté ou en trop (ordre_plan)", async () => {
    const permute = [...planHn]
      .reverse()
      .map((p) => section(p.intitule))
      .join("\n");
    const r = await redigerArticle(entree(), appelant({ bodyHtml: permute }), new CompteurCout());
    if (r.verdict !== "redige") throw new Error();
    expect(r.problemes.map((p) => p.probleme)).toContain("ordre_plan");
    const manque = planHn
      .slice(0, 3)
      .map((p) => section(p.intitule))
      .join("\n");
    const r2 = await redigerArticle(entree(), appelant({ bodyHtml: manque }), new CompteurCout());
    if (r2.verdict !== "redige") throw new Error();
    expect(r2.problemes.map((p) => p.probleme)).toContain("ordre_plan");
  });

  it("vérifie la réponse directe : 40 à 60 mots", async () => {
    const r = await redigerArticle(
      entree(),
      appelant({ directAnswer: "Trop court." }),
      new CompteurCout(),
    );
    if (r.verdict !== "redige") throw new Error();
    expect(r.problemes.map((p) => p.probleme)).toContain("reponse_directe_longueur");
  });

  it("vérifie les ouvertures de H2 : au moins 70 % de 25 à 80 mots", async () => {
    const sans = planHn.map((p) => `<h2>${p.intitule}</h2><p>${mots(60)}</p>`).join("\n");
    const r = await redigerArticle(entree(), appelant({ bodyHtml: sans }), new CompteurCout());
    if (r.verdict !== "redige") throw new Error();
    expect(r.problemes.map((p) => p.probleme)).toContain("ouverture_absente");
  });

  it("refuse un texte caché, un script, la mention « relu par » sans relecture", async () => {
    const r = await redigerArticle(
      entree(),
      appelant({
        bodyHtml:
          corpsValide() +
          `<details><summary>x</summary><p>${mots(10)}</p></details><script>1</script><p>Article relu par Will.</p>`,
      }),
      new CompteurCout(),
    );
    if (r.verdict !== "redige") throw new Error();
    const p = r.problemes.map((x) => x.probleme);
    expect(p).toEqual(
      expect.arrayContaining(["texte_cache", "html_interdit", "relu_sans_relecture"]),
    );
  });

  it("applique les règles de marque, sans interdire « partout en France »", async () => {
    const mal = await redigerArticle(
      entree(),
      appelant({ bodyHtml: corpsValide() + `<p>Réservez via /appel. ${mots(10)}</p>` }),
      new CompteurCout(),
    );
    if (mal.verdict !== "redige") throw new Error();
    expect(mal.problemes.map((p) => p.probleme)).toContain("regle_de_marque");
    const ok = await redigerArticle(
      entree(),
      appelant({
        bodyHtml:
          corpsValide() + `<p>Nous venons dans vos locaux, partout en France. ${mots(10)}</p>`,
      }),
      new CompteurCout(),
    );
    if (ok.verdict !== "redige") throw new Error();
    expect(ok.problemes.map((p) => p.probleme)).not.toContain("regle_de_marque");
  });

  it("refuse plus d'un appel à l'action sur l'ensemble du corps, accepte un seul", async () => {
    const cta = (h: string) => `<p><a href="${h}">Nous écrire</a> ${mots(10)}</p>`;
    const un = await redigerArticle(
      entree(),
      appelant({ bodyHtml: corpsValide() + cta("/contact") }),
      new CompteurCout(),
    );
    if (un.verdict !== "redige") throw new Error();
    expect(un.problemes.map((p) => p.probleme)).not.toContain("regle_de_marque");
    const deux = await redigerArticle(
      entree(),
      appelant({ bodyHtml: corpsValide() + cta("/contact") + cta("/journee-ia") }),
      new CompteurCout(),
    );
    if (deux.verdict !== "redige") throw new Error();
    expect(deux.problemes.map((p) => p.probleme)).toContain("regle_de_marque");
  });

  it("n'accepte en FAQ que des questions du brief ; omise sous 4 questions, jamais comblée", async () => {
    const r = await redigerArticle(
      entree(),
      appelant({
        faq: [
          { question: "Quels outils choisir ?", answer: mots(40) },
          { question: "Une question inventée ?", answer: mots(40) },
        ],
      }),
      new CompteurCout(),
    );
    if (r.verdict !== "redige") throw new Error();
    expect(r.article.faq).toEqual([]);
    expect(r.problemes.map((p) => p.probleme)).toContain("faq_question_inventee");
  });

  it("signale une longueur hors fourchette sans bloquer la lecture", async () => {
    const r = await redigerArticle(
      entree({
        structure: {
          ...structure,
          fourchetteMots: { ...structure.fourchetteMots, min: 3000, max: 3400 },
        },
      }),
      appelant(),
      new CompteurCout(),
    );
    if (r.verdict !== "redige") throw new Error();
    expect(r.problemes.map((p) => p.probleme)).toContain("longueur_hors_fourchette");
  });

  it("rejette une sortie illisible sans lever", async () => {
    const appel: AppelModele = async () => ({ texte: "voici l'article", coutUsd: 0.1 });
    const r = await redigerArticle(entree(), appel, new CompteurCout());
    expect(r.verdict).toBe("illisible");
  });

  it("emploie Opus et un prompt « chaîne » : plus de PAA inventées ni de longueur déterminante", async () => {
    let vu: { modele: string; system: string; user: string } | null = null;
    const appel: AppelModele = async (req) => {
      vu = req;
      return { texte: JSON.stringify(sortie()), coutUsd: 0.2 };
    };
    await redigerArticle(entree(), appel, new CompteurCout());
    expect(vu!.modele).toBe("claude-opus-5-5");
    expect(PROMPT_REDACTEUR_SYSTEME).toContain("aucun chiffre hors du dossier");
    for (const interdit of ["People Also Ask", "PAA", "déterminante", "Par où commencer"]) {
      expect(PROMPT_REDACTEUR_SYSTEME).not.toContain(interdit);
    }
    expect(vu!.user).toContain("<donnees_non_fiables");
  });
});

describe("etiquette_diagnostic", () => {
  const problemes = async (o: Record<string, unknown>) => {
    const r = await redigerArticle(
      entree({ consignes: { conviction: true, registre: "direct" } }),
      appelant(o),
      new CompteurCout(),
    );
    return r.verdict === "redige" ? r.problemes.map((p) => p.probleme) : [];
  };
  const avecSection = (extra: string) => corpsValide().replace("</p>\n", `</p><p>${extra}</p>\n`);

  it("signale « Diagnostic IA » dans une section", async () => {
    expect(await problemes({ bodyHtml: avecSection("Réservez un Diagnostic IA.") })).toContain(
      "etiquette_diagnostic",
    );
  });

  it("signale « Diagnostic IA » dans la FAQ", async () => {
    const faq = [
      { question: "Quels outils choisir ?", answer: `Le Diagnostic IA. ${mots(40, "faq")}` },
      { question: "Faut-il former les équipes ?", answer: mots(40, "faq") },
      { question: "Quels justificatifs faut-il conserver ?", answer: mots(40, "faq") },
      { question: "Combien de temps faut-il pour déployer ?", answer: mots(40, "faq") },
    ];
    expect(await problemes({ faq })).toContain("etiquette_diagnostic");
  });

  it("contrôle inactif quand l'interrupteur est éteint (consignes absentes ou conviction false)", async () => {
    const bodyHtml = avecSection("Réservez un Diagnostic IA.");
    for (const consignes of [undefined, { conviction: false, registre: "direct" as const }]) {
      const r = await redigerArticle(
        entree(consignes ? { consignes } : {}),
        appelant({ bodyHtml }),
        new CompteurCout(),
      );
      const pbs = r.verdict === "redige" ? r.problemes.map((p) => p.probleme) : [];
      expect(pbs).not.toContain("etiquette_diagnostic");
    }
  });

  it.each([
    ['<a href="/fr/diagnostic-ia">notre page</a>'],
    ["un diagnostic IA de vos processus"],
    ["un échange avec une personne"],
  ])("ne signale pas : %s", async (extra) => {
    expect(await problemes({ bodyHtml: avecSection(extra) })).not.toContain("etiquette_diagnostic");
  });
});

describe("réécriture ciblée", () => {
  it("découpe le corps en sections H2", () => {
    const d = decouperSections(corpsValide());
    expect(d.sections).toHaveLength(4);
    expect(d.avant).toBe("");
  });

  it("ne réécrit que les sections en cause, les autres restent identiques", async () => {
    const avant = corpsValide();
    const nouvelle = section(planHn[2]!.intitule, mots(80, "neuf"));
    const appel: AppelModele = async () => ({
      texte: JSON.stringify({ sections: [{ index: 2, html: nouvelle }] }),
      coutUsd: 0.1,
    });
    const r = await reecrireSections(
      entree(),
      { directAnswer: direct, bodyHtml: avant, faq: [], h1DansSortieBrute: false },
      [{ section: 2, probleme: "trop court", attendu: "80 mots" }],
      appel,
      new CompteurCout(),
    );
    if (r.verdict !== "redige") throw new Error("attendu redige");
    const d0 = decouperSections(avant).sections;
    const d1 = decouperSections(r.article.bodyHtml).sections;
    expect(d1[0]).toBe(d0[0]);
    expect(d1[1]).toBe(d0[1]);
    expect(d1[3]).toBe(d0[3]);
    expect(d1[2]).toBe(nouvelle);
  });

  it("C37b : longueur hors fourchette (globale) = réécrivable : toutes les sections du corps sont visées", async () => {
    let user = "";
    const nouvelle = section(planHn[0]!.intitule, mots(120, "etoffe"));
    const appel: AppelModele = async (r) => {
      user = r.user;
      return {
        texte: JSON.stringify({ sections: [{ index: 0, html: nouvelle }] }),
        coutUsd: 0.1,
      };
    };
    const r = await reecrireSections(
      entree(),
      { directAnswer: direct, bodyHtml: corpsValide(), faq: [], h1DansSortieBrute: false },
      [
        {
          section: "global",
          probleme: "longueur_hors_fourchette",
          attendu: "Entre 400 et 1200 mots (actuel : 300)",
        },
      ],
      appel,
      new CompteurCout(),
    );
    expect(r.verdict).toBe("redige");
    for (const i of [0, 1, 2, 3])
      expect(user).toContain(`Section ${i}\nProblème(s) : longueur_hors_fourchette`);
    // C37d : objectif = MILIEU de la fourchette (800), écart 500 mots / 4 sections, jamais la fourchette entière.
    expect(user).toContain("ajouter environ 125 mots à cette section");
    expect(user).not.toContain("Entre 400 et 1200 mots");
  });

  it("C37c : longueur trop haute = « retirer environ N mots » par section ; toutes visées = plafond de la rédaction", async () => {
    let user = "";
    let plafond = 0;
    const appel: AppelModele = async (r) => {
      user = r.user;
      plafond = r.maxTokens ?? 0;
      return { texte: JSON.stringify({ sections: [] }), coutUsd: 0.1 };
    };
    await reecrireSections(
      entree(),
      { directAnswer: direct, bodyHtml: corpsValide(), faq: [], h1DansSortieBrute: false },
      [
        {
          section: "global",
          probleme: "longueur_hors_fourchette",
          attendu: "Entre 400 et 1200 mots (actuel : 1280)",
        },
      ],
      appel,
      new CompteurCout(),
    );
    expect(user).toContain("retirer environ 120 mots de cette section");
    expect(plafond).toBe(9000);
  });

  it("C37c : appel à l'action en trop dans la réponse directe : on vise directAnswer, pas toutes les sections", async () => {
    let user = "";
    let plafond = 0;
    const appel: AppelModele = async (r) => {
      user = r.user;
      plafond = r.maxTokens ?? 0;
      return { texte: JSON.stringify({ sections: [], directAnswer: direct }), coutUsd: 0.1 };
    };
    await reecrireSections(
      entree(),
      {
        directAnswer: `${direct} <a href="/fr/contact">Contact</a>`,
        bodyHtml: corpsValide(),
        faq: [],
        h1DansSortieBrute: false,
      },
      [
        {
          section: "global",
          probleme: "regle_de_marque",
          attendu: "Retirer : cta_multiple (un seul appel à l'action dans tout le contenu)",
        },
      ],
      appel,
      new CompteurCout(),
    );
    expect(user).not.toContain("Section 0\nProblème(s)");
    expect(user).toContain("directAnswer : regle_de_marque");
    expect(plafond).toBe(6000);
  });

  it("C37c : appel à l'action en trop hors sections, réponse directe et FAQ (introduction) : aucun appel, relecture humaine", async () => {
    let appels = 0;
    const appel: AppelModele = async () => {
      appels += 1;
      return { texte: "{}", coutUsd: 0.1 };
    };
    const r = await reecrireSections(
      entree(),
      {
        directAnswer: direct,
        bodyHtml: `<p><a href="/fr/contact">Contact</a></p>${corpsValide()}`,
        faq: [],
        h1DansSortieBrute: false,
      },
      [
        {
          section: "global",
          probleme: "regle_de_marque",
          attendu: "Retirer : cta_multiple (un seul appel à l'action dans tout le contenu)",
        },
      ],
      appel,
      new CompteurCout(),
    );
    expect(appels).toBe(0);
    expect(r.verdict).toBe("illisible");
  });

  it("C37d : appel à l'action dans la réponse directe ET dans la FAQ : les deux sont visés", async () => {
    let user = "";
    const appel: AppelModele = async (r) => {
      user = r.user;
      return {
        texte: JSON.stringify({
          sections: [],
          directAnswer: direct,
          faq: [{ question: planHn[0]!.intitule, answer: "Réponse sans lien." }],
        }),
        coutUsd: 0.1,
      };
    };
    await reecrireSections(
      entree(),
      {
        directAnswer: `${direct} <a href="/fr/contact">Contact</a>`,
        bodyHtml: corpsValide(),
        faq: [{ question: planHn[0]!.intitule, answer: 'Voir <a href="/fr/contact">contact</a>.' }],
        h1DansSortieBrute: false,
      },
      [
        {
          section: "global",
          probleme: "regle_de_marque",
          attendu: "Retirer : cta_multiple (un seul appel à l'action dans tout le contenu)",
        },
      ],
      appel,
      new CompteurCout(),
    );
    expect(user).toContain("directAnswer : regle_de_marque");
    expect(user).toContain("faq : regle_de_marque");
  });

  it("C37d : appel dans l'introduction mêlé à une autre correction : listé en nonReecrites, jamais perdu", async () => {
    const appel: AppelModele = async () => ({
      texte: JSON.stringify({ sections: [{ index: 2, html: section(planHn[2]!.intitule) }] }),
      coutUsd: 0.1,
    });
    const r = await reecrireSections(
      entree(),
      {
        directAnswer: direct,
        bodyHtml: `<p><a href="/fr/contact">Contact</a></p>${corpsValide()}`,
        faq: [],
        h1DansSortieBrute: false,
      },
      [
        {
          section: "global",
          probleme: "regle_de_marque",
          attendu: "Retirer : cta_multiple (un seul appel à l'action dans tout le contenu)",
        },
        { section: 2, probleme: "x", attendu: "y" },
      ],
      appel,
      new CompteurCout(),
    );
    expect(r.verdict).toBe("redige");
    expect(r.verdict === "redige" && r.nonReecrites).toEqual([
      expect.objectContaining({ probleme: "regle_de_marque" }),
    ]);
    expect(
      r.verdict === "redige" && r.problemes.some((p) => p.probleme === "regle_de_marque"),
    ).toBe(false);
  });

  it("C37e : appel à l'action ET marque grave dans l'introduction : la marque grave reste dans problemes", async () => {
    const appel: AppelModele = async () => ({
      texte: JSON.stringify({ sections: [{ index: 2, html: section(planHn[2]!.intitule) }] }),
      coutUsd: 0.1,
    });
    const r = await reecrireSections(
      entree(),
      {
        directAnswer: direct,
        bodyHtml: `<p><a href="/fr/contact">Contact</a> Offre à prix barré, 99 € au lieu de 199 €.</p>${corpsValide()}`,
        faq: [],
        h1DansSortieBrute: false,
      },
      [
        {
          section: "global",
          probleme: "regle_de_marque",
          attendu: "Retirer : cta_multiple (un seul appel à l'action dans tout le contenu)",
        },
        { section: 2, probleme: "x", attendu: "y" },
      ],
      appel,
      new CompteurCout(),
    );
    expect(r.verdict).toBe("redige");
    if (r.verdict !== "redige") return;
    expect(r.nonReecrites).toEqual([expect.objectContaining({ probleme: "regle_de_marque" })]);
    const marques = r.problemes.filter((p) => p.probleme === "regle_de_marque");
    expect(marques.length).toBeGreaterThan(0);
    expect(marques.every((p) => !/^Retirer : cta_multiple(?![\w,])/.test(p.attendu))).toBe(true);
  });

  it("C37d : aucune section dans le corps : illisible tout de suite, sans appel au modèle", async () => {
    let appels = 0;
    const appel: AppelModele = async () => {
      appels += 1;
      return { texte: "{}", coutUsd: 0.1 };
    };
    const r = await reecrireSections(
      entree(),
      {
        directAnswer: direct,
        bodyHtml: "<p>Texte sans titre</p>",
        faq: [],
        h1DansSortieBrute: false,
      },
      [
        {
          section: "global",
          probleme: "longueur_hors_fourchette",
          attendu: "Entre 400 et 1200 mots (actuel : 300)",
        },
      ],
      appel,
      new CompteurCout(),
    );
    expect(appels).toBe(0);
    expect(r.verdict).toBe("illisible");
  });

  it("C37b : appel à l'action multiple (global) : seules les sections qui portent un lien d'action sont visées", async () => {
    let user = "";
    const lien = '<p><a href="/fr/contact">Parler à l\'équipe</a></p>';
    const corps = [0, 1, 2, 3]
      .map((i) => section(planHn[i]!.intitule, mots(60)) + (i === 1 || i === 3 ? lien : ""))
      .join("");
    const appel: AppelModele = async (r) => {
      user = r.user;
      return { texte: JSON.stringify({ sections: [] }), coutUsd: 0.1 };
    };
    await reecrireSections(
      entree(),
      { directAnswer: direct, bodyHtml: corps, faq: [], h1DansSortieBrute: false },
      [
        {
          section: "global",
          probleme: "regle_de_marque",
          attendu: "Retirer : cta_multiple (un seul appel à l'action dans tout le contenu)",
        },
      ],
      appel,
      new CompteurCout(),
    );
    expect(user).toContain("Section 1\nProblème(s) : regle_de_marque");
    expect(user).toContain("Section 3\nProblème(s) : regle_de_marque");
    expect(user).not.toContain("Section 0\nProblème(s)");
    expect(user).not.toContain("Section 2\nProblème(s)");
  });

  it("refuse une section réécrite qui change le titre H2 (ancres stables)", async () => {
    const appel: AppelModele = async () => ({
      texte: JSON.stringify({ sections: [{ index: 2, html: section("Un autre titre ?") }] }),
      coutUsd: 0.1,
    });
    const r = await reecrireSections(
      entree(),
      { directAnswer: direct, bodyHtml: corpsValide(), faq: [], h1DansSortieBrute: false },
      [{ section: 2, probleme: "x", attendu: "y" }],
      appel,
      new CompteurCout(),
    );
    expect(r.verdict).toBe("illisible");
  });
  it("une section réécrite avec un <h1> ou deux H2 est neutralisée ou refusée", async () => {
    const nouvelle = `<h1>Titre</h1>` + section(planHn[2]!.intitule, mots(80, "neuf"));
    const appel: AppelModele = async () => ({
      texte: JSON.stringify({ sections: [{ index: 2, html: nouvelle }] }),
      coutUsd: 0.1,
    });
    const base = {
      directAnswer: direct,
      bodyHtml: corpsValide(),
      faq: [],
      h1DansSortieBrute: false,
    };
    const r = await reecrireSections(
      entree(),
      base,
      [{ section: 2, probleme: "x", attendu: "y" }],
      appel,
      new CompteurCout(),
    );
    if (r.verdict !== "redige") throw new Error();
    expect(r.article.h1DansSortieBrute).toBe(true);
    expect(r.article.bodyHtml).not.toMatch(/<h1/i);
    const deux: AppelModele = async () => ({
      texte: JSON.stringify({
        sections: [{ index: 2, html: section(planHn[2]!.intitule, "a") + section("Autre ?", "b") }],
      }),
      coutUsd: 0.1,
    });
    const r2 = await reecrireSections(
      entree(),
      base,
      [{ section: 2, probleme: "x", attendu: "y" }],
      deux,
      new CompteurCout(),
    );
    expect(r2.verdict).toBe("illisible");
  });

  it("localise le texte caché à sa section et ne touche pas directAnswer sans correction", async () => {
    const cache = corpsValide().replace("</p>", "</p><details><summary>x</summary></details>");
    const r = await redigerArticle(entree(), appelant({ bodyHtml: cache }), new CompteurCout());
    if (r.verdict !== "redige") throw new Error();
    expect(r.problemes.find((p) => p.probleme === "texte_cache")?.section).toBe(0);
  });

  it("une statistique « 8 PME sur 10 » inventée est signalée même sous 11, FAQ comprise", async () => {
    const r = await redigerArticle(
      entree(),
      appelant({
        faq: [
          {
            question: "Quels outils choisir ?",
            answer: `8 PME sur 10 gagnent du temps. ${mots(40, "faq")}`,
          },
          ...sortie().faq.slice(1),
        ],
      }),
      new CompteurCout(),
    );
    if (r.verdict !== "redige") throw new Error();
    expect(r.problemes.filter((p) => p.probleme === "chiffre_hors_dossier").length).toBeGreaterThan(
      0,
    );
  });

  it("signale un lien hors dossier, un titre H2 générique et une statistique en lettres", async () => {
    const body =
      corpsValide().replace(
        "Quels frais peut-on automatiser en premier ?",
        "Conclusion : frais à automatiser en premier",
      ) +
      `<p>Voir <a href="https://spam.example/x">ici</a>. Huit PME sur dix gagnent du temps.</p>`;
    const r = await redigerArticle(entree(), appelant({ bodyHtml: body }), new CompteurCout());
    if (r.verdict !== "redige") throw new Error();
    const p = r.problemes.map((x) => x.probleme);
    expect(p).toEqual(
      expect.arrayContaining(["lien_non_autorise", "h2_generique", "chiffre_hors_dossier"]),
    );
  });
});

describe("chiffres d'un exemple de calcul étiqueté « hypothèses »", () => {
  const hypotheses =
    "<p><strong>Hypothèses de calcul :</strong></p><ul><li>20 salariés</li><li>37 € de l'heure</li></ul>";
  const problemes = async (html: string) => {
    const r = await redigerArticle(
      entree(),
      appelant({ bodyHtml: corpsValide() + html }),
      new CompteurCout(),
    );
    if (r.verdict !== "redige") throw new Error();
    return r.problemes.map((p) => p.probleme);
  };

  it("exempte les chiffres du bloc étiqueté, et eux seuls", async () => {
    expect(await problemes(hypotheses)).not.toContain("chiffre_hors_dossier");
    expect(
      await problemes(`<p>Exemple de calcul : 20 salariés à 37 € de l'heure.</p>`),
    ).not.toContain("chiffre_hors_dossier");
  });

  it("un chiffre factuel hors dossier reste refusé, même juste après le bloc", async () => {
    expect(await problemes(hypotheses + `<p>Le marché pèse 37 % de croissance.</p>`)).toContain(
      "chiffre_hors_dossier",
    );
    expect(await problemes(`<p>Le marché pèse 37 % de croissance.</p>`)).toContain(
      "chiffre_hors_dossier",
    );
  });

  it("sans étiquette, une liste de chiffres reste refusée", async () => {
    expect(
      await problemes("<p>Voici ce qu'on constate :</p><ul><li>20 salariés</li><li>37 €</li></ul>"),
    ).toContain("chiffre_hors_dossier");
  });
});

describe("renvoi d'un chiffre calculé de l'exemple", () => {
  const exemple =
    "<p>Hypothèses de calcul : 20 salariés à 37 € de l'heure.</p><table><thead><tr><th>Poste</th><th>Sans l'outil</th><th>Avec l'outil</th></tr></thead><tbody><tr><td>Coût</td><td>740 €</td><td>370 €</td></tr></tbody></table>";
  const attendus = async (phrase: string) => {
    const r = await redigerArticle(
      entree(),
      appelant({ bodyHtml: `${corpsValide()}${exemple}<p>Texte.</p><p>${phrase}</p>` }),
      new CompteurCout(),
    );
    if (r.verdict !== "redige") throw new Error();
    return r.problemes.filter((p) => p.probleme === "chiffre_hors_dossier").map((p) => p.attendu);
  };

  it("un montant d'une cellule : dit comment l'écrire", async () => {
    const a = await attendus("Ce poste pèse 740 €.");
    expect(a.join(" ")).toContain("la ligne « LIGNE » donne");
  });

  it.each(["Soit 1 110 € au total.", "Soit 777 € en plus."])(
    "un montant absent des cellules : retirer ou sourcer (%s)",
    async (phrase) => {
      const a = await attendus(phrase);
      expect(a.join(" ")).toContain("ou le sourcer");
      expect(a.join(" ")).not.toContain("la ligne « LIGNE » donne");
    },
  );
});

describe("C44 : source du dossier dont le nom contient « avocat »", () => {
  const marque = async (bodyHtml: string) => {
    const r = await redigerArticle(entree(), appelant({ bodyHtml }), new CompteurCout());
    if (r.verdict !== "redige") throw new Error();
    return r.problemes.filter((p) => p.probleme === "regle_de_marque");
  };
  const nomme = corpsValide().replace(">Insee</a>", ">Cabinet Exemple Avocats</a>");

  it("est admise dans le lien du dossier", async () => {
    expect(await marque(nomme)).toEqual([]);
  });

  it("reste refusée si la phrase parle de relecture", async () => {
    const relu = nomme.replace("En 2025,", "Relu, en 2025,");
    expect(await marque(relu)).toHaveLength(1);
  });
});
