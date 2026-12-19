import { describe, expect, it, vi } from "vitest";
import { CorrectionImpossibleError, corrigerArticle } from "../corriger-article";
import type { PortsCorrection, ReponseGeneration } from "../corriger-article";

const CORPS =
  "<h2>Intro</h2><p>Ce paragraphe parle du sujet de façon générale et reste inchangé ici.</p>" +
  "<h2>Chiffres</h2><p>Le taux annoncé est de 42 pour cent selon notre étude interne.</p>" +
  '<section id="sources-axion"><h2>Sources</h2><ul><li><a href="https://source.example/a">Source A</a></li></ul></section>';

const PREV = {
  title: "Titre",
  metaTitle: "Meta titre",
  metaDescription: "Meta description",
  slug: "mon-slug",
  directAnswer: "Réponse directe",
  bodyHtml: CORPS,
  faq: [{ question: "Q ?", answer: "R." }],
  tags: ["ia"],
  plannedH2Count: 3,
  kbEntryIds: ["k1"],
  citations: [{ url: "https://source.example/a", title: "A" }],
  // anciennes preuves : ne doivent JAMAIS sortir
  affirmations: ["x"],
  sourcesFactCheck: [{ url: "u" }],
  barrieresRelecture: [{ code: "z" }],
  equipe: { a: 1 },
  judgeIssues: "consigne",
  factCheckClaudeAbouti: true,
};

const rep = (o: unknown, extra: Partial<ReponseGeneration> = {}): ReponseGeneration => ({
  output: JSON.stringify(o),
  costUsd: 0.05,
  tokensInput: 100,
  tokensOutput: 50,
  ...extra,
});

const ports = (
  reponses: ReponseGeneration[],
): PortsCorrection & { generer: ReturnType<typeof vi.fn> } => {
  const generer = vi.fn(async () => reponses.shift()!);
  return { generer, checkDoctrine: async () => ({ passed: true }) };
};

const entree = {
  jobId: "j1",
  contentType: "blog_from_title",
  consigne: "Corrigez le taux.",
  prev: PREV,
};

describe("corrigerArticle", () => {
  it("corrige un passage, laisse le reste identique et retire la source", async () => {
    const p = ports([
      rep({
        remplacements: [
          {
            cherche: "Le taux annoncé est de 42 pour cent selon",
            remplace: "Le taux annoncé est de 40 pour cent selon",
          },
        ],
        sourcesARetirer: ["https://source.example/a"],
      }),
    ]);
    const o = await corrigerArticle(entree, p);
    expect(p.generer).toHaveBeenCalledTimes(1);
    expect(o.bodyHtml).toContain("40 pour cent");
    expect(o.bodyHtml).toContain(
      "Ce paragraphe parle du sujet de façon générale et reste inchangé ici.",
    );
    expect(o.bodyHtml).not.toContain("source.example");
    expect(o.sourcesRetirees).toEqual(["https://source.example/a"]);
    expect(o.citations).toEqual([]);
    expect(o.slug).toBe("mon-slug");
    expect(o.correctionHumaine?.appliques).toBe(1);
  });

  it("ne reprend aucune ancienne preuve", async () => {
    const p = ports([
      rep({
        remplacements: [
          {
            cherche: "Le taux annoncé est de 42 pour cent selon",
            remplace: "Le taux annoncé est de 40 pour cent selon",
          },
        ],
      }),
    ]);
    const o = (await corrigerArticle(entree, p)) as unknown as Record<string, unknown>;
    for (const k of [
      "affirmations",
      "sourcesFactCheck",
      "barrieresRelecture",
      "equipe",
      "judgeIssues",
      "factCheckClaudeAbouti",
    ]) {
      expect(o[k]).toBeUndefined();
    }
    expect(o["versionsPrecedentes"]).toBeUndefined();
  });

  it("relance UNE fois avec les refus et cumule le coût", async () => {
    const p = ports([
      rep({
        remplacements: [
          { cherche: "passage totalement introuvable ici", remplace: "x" },
          {
            cherche: "Le taux annoncé est de 42 pour cent selon",
            remplace: "Le taux annoncé est de 40 pour cent selon",
          },
        ],
      }),
      rep({
        remplacements: [
          {
            cherche: "Le taux annoncé est de 42 pour cent selon",
            remplace: "Le taux annoncé est de 41 pour cent selon",
          },
        ],
      }),
    ]);
    const o = await corrigerArticle(entree, p);
    expect(p.generer).toHaveBeenCalledTimes(2);
    expect(p.generer.mock.calls[1]![0].userPrompt).toContain("introuvable");
    expect(o.totalCostUsd).toBeCloseTo(0.1);
    expect(o.totalTokens).toBe(300);
    // La 1re passe a réussi sur ce passage : la 2e ne l'efface jamais.
    expect(o.bodyHtml).toContain("40 pour cent");
    expect(o.bodyHtml).not.toContain("41 pour cent");
  });

  it("item 2 : la 2e réponse ne perd pas la correction de la 1re ; elle y ajoute la sienne", async () => {
    const A = {
      cherche: "Le taux annoncé est de 42 pour cent selon",
      remplace: "Le taux annoncé est de 40 pour cent selon",
    };
    const B = {
      cherche: "Ce paragraphe parle du sujet de façon générale",
      remplace: "Ce paragraphe traite du sujet de façon générale",
    };
    const refus = { cherche: "passage totalement introuvable ici", remplace: "x" };
    const p = ports([
      rep({
        remplacements: [A, refus],
        champs: { title: "Titre 2" },
        sourcesARetirer: ["https://source.example/a"],
      }),
      // La 2e réponse OUBLIE A : A doit rester appliqué.
      rep({ remplacements: [B], champs: { metaDescription: "Meta 2" } }),
    ]);
    const o = await corrigerArticle(entree, p);
    expect(o.bodyHtml).toContain("40 pour cent");
    expect(o.bodyHtml).toContain("traite du sujet");
    expect(o.title).toBe("Titre 2");
    expect(o.metaDescription).toBe("Meta 2");
    expect(o.sourcesRetirees).toEqual(["https://source.example/a"]);
    expect(o.bodyHtml).not.toContain("source.example");
  });

  it("item 2 : fusion impossible (étendue dépassée) → meilleure passe gardée, le reste signalé", async () => {
    const P1 = "Premier paragraphe " + "alpha ".repeat(40);
    const P2 = "Deuxième paragraphe " + "bravo ".repeat(40);
    const P3 = "Troisième paragraphe " + "charlie ".repeat(40);
    const corps = `<p>${P1}</p><p>${P2}</p><p>${P3}</p>`;
    const refus = { cherche: "passage totalement introuvable ici", remplace: "x" };
    // Chaque passe couvre ~1/3 à 1/2 du corps, l'union dépasse la moitié.
    const r1 = { cherche: `${P1}</p><p>${P2.slice(0, 120)}`, remplace: "Un" };
    const r2 = { cherche: `${P2.slice(120)}</p><p>${P3}`, remplace: "Deux" };
    const p = ports([rep({ remplacements: [r1, refus] }), rep({ remplacements: [r2] })]);
    const o = await corrigerArticle(
      { ...entree, prev: { ...PREV, bodyHtml: corps, citations: [] } },
      p,
    );
    expect(o.bodyHtml).toContain("Un");
    expect(o.correctionHumaine?.pointsNonTraites.join(" ")).toMatch(/Fusion des deux passes/);
  });

  it("item 3 : panne à la relance, la 1re passe a appliqué → elle est gardée", async () => {
    const refus = { cherche: "passage totalement introuvable ici", remplace: "x" };
    const rs = [rep({ remplacements: [refus, BON] })];
    const generer = vi.fn(async () => {
      const r = rs.shift();
      if (r) return r;
      throw new Error("plafond atteint");
    });
    const o = await corrigerArticle(entree, {
      generer,
      checkDoctrine: async () => ({ passed: true }),
    });
    expect(o.bodyHtml).toContain("40 pour cent");
    expect(o.correctionHumaine?.pointsNonTraites.join(" ")).toMatch(/Relance non faite/);
  });

  it("item 3 : annulation du job pendant la relance → remonte telle quelle, sans enveloppe", async () => {
    const refus = { cherche: "passage totalement introuvable ici", remplace: "x" };
    const rs = [rep({ remplacements: [refus, BON] })];
    const annule = Object.assign(new Error("Job j1 annulé"), { name: "JobAnnuleError" });
    const generer = vi.fn(async () => {
      const r = rs.shift();
      if (r) return r;
      throw annule;
    });
    const e = await corrigerArticle(entree, {
      generer,
      checkDoctrine: async () => ({ passed: true }),
    }).catch((x) => x);
    expect(e).toBe(annule);
    expect(e).not.toBeInstanceOf(CorrectionImpossibleError);
  });

  it("item 3 : annulation au premier appel (après coût) → aussi telle quelle", async () => {
    const annule = Object.assign(new Error("annulé"), { name: "JobAnnuleError" });
    const e = await corrigerArticle(entree, {
      generer: async () => {
        throw annule;
      },
      checkDoctrine: async () => ({ passed: true }),
    }).catch((x) => x);
    expect(e).toBe(annule);
  });

  it("item 5 : seules des sources retirées → pas de « Aucun point corrigé », la source part", async () => {
    const o = await corrigerArticle(
      entree,
      ports([rep({ sourcesARetirer: ["https://source.example/a"] })]),
    );
    expect(o.bodyHtml).not.toContain("source.example");
    expect(o.sourcesRetirees).toEqual(["https://source.example/a"]);
    expect(o.correctionHumaine?.appliques).toBe(1);
  });

  it("item 5 : source absente de l'article et des citations → toujours « Aucun point »", async () => {
    const e = await corrigerArticle(
      entree,
      ports([rep({ sourcesARetirer: ["https://inconnue.example/z"] })]),
    ).catch((x) => x);
    expect(e).toBeInstanceOf(CorrectionImpossibleError);
    expect(e.message).toMatch(/Aucun point/);
  });

  it("garde l'application partielle et note les points non traités", async () => {
    const refus = { cherche: "passage totalement introuvable ici", remplace: "x" };
    const bon = {
      cherche: "Le taux annoncé est de 42 pour cent selon",
      remplace: "Le taux annoncé est de 40 pour cent selon",
    };
    const p = ports([rep({ remplacements: [refus, bon] }), rep({ remplacements: [refus, bon] })]);
    const o = await corrigerArticle(entree, p);
    expect(p.generer).toHaveBeenCalledTimes(2);
    expect(o.correctionHumaine?.appliques).toBe(1);
    expect(o.correctionHumaine?.pointsNonTraites).toHaveLength(1);
    expect(o.correctionHumaine?.pointsNonTraites[0]).toContain("passage totalement introuvable");
    expect(o.bodyHtml).toContain("40 pour cent");
    expect(o.bodyHtml).not.toContain("42 pour cent");
  });

  it("JSON illisible : erreur, aucun résultat", async () => {
    const p = ports([{ output: "n'importe quoi", costUsd: 0.02, tokensInput: 1, tokensOutput: 1 }]);
    await expect(corrigerArticle(entree, p)).rejects.toBeInstanceOf(CorrectionImpossibleError);
  });

  it("sortie tronquée : erreur", async () => {
    const p = ports([rep({ remplacements: [] }, { tronque: true })]);
    await expect(corrigerArticle(entree, p)).rejects.toThrow(/coupée/);
  });

  it("zéro changement : erreur", async () => {
    const p = ports([rep({ remplacements: [], nonTraites: ["impossible"] })]);
    await expect(corrigerArticle(entree, p)).rejects.toThrow(/Aucun point/);
  });

  it("étendue > 50 % : renvoie vers Régénérer", async () => {
    const p = ports([
      rep({ remplacements: [{ cherche: CORPS.slice(0, CORPS.length - 20), remplace: "x" }] }),
    ]);
    await expect(corrigerArticle(entree, p)).rejects.toThrow(/Régénérer/);
  });

  const BON = {
    cherche: "Le taux annoncé est de 42 pour cent selon",
    remplace: "Le taux annoncé est de 40 pour cent selon",
  };
  const cumulDe = (e: unknown) => e as CorrectionImpossibleError;

  it("champs : jeton, URL et « (source : » refusés, ancienne valeur gardée", async () => {
    const p = ports([
      rep({
        remplacements: [BON],
        champs: {
          title: "Titre {{price:x}}",
          metaTitle: "Voir https://pirate.invalid/a",
          metaDescription: "Desc (source : Axion-IA)",
          directAnswer: "Réponse // //pirate.invalid/z",
          keyTakeaway: "Point clé {{ ouvert",
        },
      }),
    ]);
    const o = await corrigerArticle(entree, p);
    expect(o.title).toBe("Titre");
    expect(o.metaTitle).toBe("Meta titre");
    expect(o.metaDescription).toBe("Meta description");
    expect(o.directAnswer).toBe("Réponse directe");
    expect(o.correctionHumaine?.pointsNonTraites.length).toBeGreaterThanOrEqual(5);
  });

  it("champs valides appliqués et comptés", async () => {
    const o = await corrigerArticle(
      entree,
      ports([rep({ champs: { title: "Nouveau titre", metaTitle: "Meta titre" } })]),
    );
    expect(o.title).toBe("Nouveau titre");
    expect(o.correctionHumaine?.appliques).toBe(1);
  });

  it("FAQ : fusion par question, question non visée conservée", async () => {
    const prev = {
      ...PREV,
      faq: [
        { question: "Q1 ?", answer: "R1." },
        { question: "Q2 ?", answer: "R2." },
      ],
    };
    const o = await corrigerArticle(
      { ...entree, prev },
      ports([
        rep({
          champs: {
            faq: [
              { question: "q2 ?", answer: "R2 corrigée." },
              { question: "Q3 ?", answer: "R3." },
            ],
          },
        }),
      ]),
    );
    expect(o.faq).toEqual([
      { question: "Q1 ?", answer: "R1." },
      { question: "Q2 ?", answer: "R2 corrigée." },
      { question: "Q3 ?", answer: "R3." },
    ]);
  });

  it("FAQ : liste vide après filtrage non appliquée ; suppression explicite seulement", async () => {
    const prev = {
      ...PREV,
      faq: [
        { question: "Q1 ?", answer: "R1." },
        { question: "Q2 ?", answer: "R2." },
      ],
    };
    const o = await corrigerArticle(
      { ...entree, prev },
      ports([rep({ remplacements: [BON], champs: { faq: [{ question: " ", answer: "" }] } })]),
    );
    expect(o.faq).toHaveLength(2);
    const o2 = await corrigerArticle(
      { ...entree, prev },
      ports([rep({ champs: { faqSupprimees: ["Q1 ?"] } })]),
    );
    expect(o2.faq).toEqual([{ question: "Q2 ?", answer: "R2." }]);
  });

  it("FAQ : un jeton ou une URL créés dans une réponse sont refusés", async () => {
    const o = await corrigerArticle(
      entree,
      ports([
        rep({
          remplacements: [BON],
          champs: { faq: [{ question: "Q ?", answer: "Voir https://pirate.invalid/a" }] },
        }),
      ]),
    );
    expect(o.faq).toEqual([{ question: "Q ?", answer: "R." }]);
    expect(o.correctionHumaine?.pointsNonTraites.join(" ")).toMatch(/FAQ/);
  });

  it("le coût payé est porté par l'erreur : illisible, tronqué, panne à la relance, doctrine", async () => {
    const illisible = await corrigerArticle(
      entree,
      ports([{ output: "bof", costUsd: 0.02, tokensInput: 3, tokensOutput: 4 }]),
    ).catch((e) => e);
    expect(cumulDe(illisible).coutUsd).toBeCloseTo(0.02);
    expect(cumulDe(illisible).tokens).toBe(7);

    const tronque = await corrigerArticle(entree, ports([rep({}, { tronque: true })])).catch(
      (e) => e,
    );
    expect(cumulDe(tronque).coutUsd).toBeCloseTo(0.05);

    const refus = { cherche: "passage totalement introuvable ici", remplace: "x" };
    // 1re passe sans aucun effet : la panne de la relance remonte (avec le cumul).
    const rs = [rep({ remplacements: [refus] })];
    const generer = vi.fn(async () => {
      const r = rs.shift();
      if (r) return r;
      throw new Error("fournisseur en panne");
    });
    const panne = await corrigerArticle(entree, {
      generer,
      checkDoctrine: async () => ({ passed: true }),
    }).catch((e) => e);
    expect(panne).toBeInstanceOf(CorrectionImpossibleError);
    expect(cumulDe(panne).coutUsd).toBeCloseTo(0.05);
    expect(cumulDe(panne).tokens).toBe(150);

    const doctrine = await corrigerArticle(entree, {
      generer: ports([rep({ remplacements: [BON] })]).generer,
      checkDoctrine: async () => {
        throw new Error("doctrine HS");
      },
    }).catch((e) => e);
    expect(doctrine).toBeInstanceOf(CorrectionImpossibleError);
    expect(cumulDe(doctrine).coutUsd).toBeCloseTo(0.05);
  });

  it("la première panne, sans appel payé, reste telle quelle", async () => {
    const e = await corrigerArticle(entree, {
      generer: async () => {
        throw new Error("HS");
      },
      checkDoctrine: async () => ({ passed: true }),
    }).catch((x) => x);
    expect(e).not.toBeInstanceOf(CorrectionImpossibleError);
  });

  it("faux succès : remplacement identique ou champ identique = erreur avec le coût", async () => {
    const e = await corrigerArticle(
      entree,
      ports([
        rep({
          remplacements: [{ cherche: BON.cherche, remplace: BON.cherche }],
          champs: { title: "Titre", faq: [{ question: "Q ?", answer: "R." }] },
        }),
      ]),
    ).catch((x) => x);
    expect(e).toBeInstanceOf(CorrectionImpossibleError);
    expect(e.message).toMatch(/Aucun point/);
    expect(cumulDe(e).coutUsd).toBeCloseTo(0.05);
  });

  it("entités et apostrophe courbe : le texte non visé reste strictement identique", async () => {
    const corps =
      "<h2>Intro</h2><p>Caf&eacute; &amp; l’équipe d’Axion restent tels quels dans ce paragraphe.</p>" +
      "<p>Le taux annoncé est de 42 pour cent selon notre étude interne.</p><p>Fin &amp; suite &eacute;crite.</p>";
    const o = await corrigerArticle(
      { ...entree, prev: { ...PREV, bodyHtml: corps, citations: [] } },
      ports([rep({ remplacements: [BON] })]),
    );
    expect(o.bodyHtml).toBe(corps.replace(BON.cherche, BON.remplace));
  });

  it("ne baisse pas la sécurité : un remplacement dangereux est assaini", async () => {
    const o = await corrigerArticle(
      entree,
      ports([
        rep({
          remplacements: [
            {
              cherche: BON.cherche,
              remplace: "Le taux <script>alert(1)</script> <img src=x onerror=alert(1)> selon",
            },
          ],
        }),
      ]),
    );
    expect(o.bodyHtml).not.toMatch(/<script|onerror/i);
  });

  it("sourcesRetirees cumulées avec celles des passes précédentes", async () => {
    const prev = { ...PREV, sourcesRetirees: ["https://ancienne.example/z"] };
    const o = await corrigerArticle(
      { ...entree, prev },
      ports([rep({ remplacements: [BON], sourcesARetirer: ["https://source.example/a/"] })]),
    );
    expect(o.sourcesRetirees).toEqual(["https://ancienne.example/z", "https://source.example/a"]);
  });

  it("doublon dans la 1re réponse : la correction survit à la relance", async () => {
    const o = await corrigerArticle(
      entree,
      ports([
        rep({
          remplacements: [
            BON,
            BON,
            { cherche: "passage totalement introuvable ici", remplace: "x" },
          ],
        }),
        rep({
          remplacements: [
            { cherche: "parle du sujet de façon générale", remplace: "parle du sujet en détail" },
          ],
        }),
      ]),
    );
    expect(o.bodyHtml).toContain(BON.remplace);
    expect(o.bodyHtml).toContain("parle du sujet en détail");
  });

  it("un champ vide à la relance n'efface pas celui de la 1re passe", async () => {
    const refus = { cherche: "passage totalement introuvable ici", remplace: "x" };
    const o = await corrigerArticle(
      entree,
      ports([
        rep({ remplacements: [BON, refus], champs: { title: "Titre corrigé" } }),
        rep({ remplacements: [], champs: { title: "" } }),
      ]),
    );
    expect(o.title).toBe("Titre corrigé");
    // Le refus que la relance n'a pas repris reste signalé.
    expect(o.correctionHumaine?.pointsNonTraites.join(" ")).toMatch(
      /passage totalement introuvable/,
    );
  });

  it("le nom de l'erreur est fixé", () => {
    expect(new CorrectionImpossibleError("x").name).toBe("CorrectionImpossibleError");
  });
});
