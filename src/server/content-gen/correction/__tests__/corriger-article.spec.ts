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
    expect(o.bodyHtml).toContain("41 pour cent");
  });

  it("garde l'application partielle et note les points non traités", async () => {
    const refus = { cherche: "passage totalement introuvable ici", remplace: "x" };
    const bon = {
      cherche: "Le taux annoncé est de 42 pour cent selon",
      remplace: "Le taux annoncé est de 40 pour cent selon",
    };
    const p = ports([rep({ remplacements: [refus, bon] }), rep({ remplacements: [refus, bon] })]);
    const o = await corrigerArticle(entree, p);
    expect(o.correctionHumaine?.pointsNonTraites.join(" ")).toContain("introuvable");
    expect(o.bodyHtml).toContain("40 pour cent");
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

  it("le nom de l'erreur est fixé", () => {
    expect(new CorrectionImpossibleError("x").name).toBe("CorrectionImpossibleError");
  });
});
