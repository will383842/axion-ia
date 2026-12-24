import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { jobsFind, articlesFind, faqFind } = vi.hoisted(() => ({
  jobsFind: vi.fn(),
  articlesFind: vi.fn(),
  faqFind: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenJob: { findMany: jobsFind },
    articleTranslation: { findMany: articlesFind },
    fAQ: { findMany: faqFind },
  },
}));

import {
  chercherDoublonSujet,
  estJobDuPlan,
  lireAutresPages,
  titresDesGuides,
} from "../controle-doublon-io";

const AVANT = new Date("2026-12-16T10:00:00Z");

beforeEach(() => {
  jobsFind.mockReset();
  articlesFind.mockReset();
  faqFind.mockReset();
  faqFind.mockResolvedValue([]);
  articlesFind.mockResolvedValue([]);
  jobsFind.mockResolvedValue([]);
});

describe("controle-doublon-io", () => {
  it("reconnaît un job du plan à sa charge", () => {
    expect(estJobDuPlan({ plan365: { id: "C490" } })).toBe(true);
    expect(estJobDuPlan({ title: "x" })).toBe(false);
  });

  it("doublon d'un article publié (toutes dates) : trouvé", async () => {
    articlesFind.mockResolvedValue([{ title: "Budget IA : le dossier", slug: "budget-ia" }]);
    const d = await chercherDoublonSujet({
      titre: "Budget IA : le dossier",
      jobId: "j1",
      jobCreeLe: AVANT,
    });
    expect(d?.code).toBe("doublon_publie");
  });

  it("doublon d'une question de la FAQ publiée : trouvé, code doublon_publie", async () => {
    faqFind.mockResolvedValue([{ questionFr: "Combien coûte une formation ?", slug: "cout" }]);
    const d = await chercherDoublonSujet({
      titre: "Combien coûte une formation ?",
      jobId: "j1",
      jobCreeLe: AVANT,
    });
    expect(d?.code).toBe("doublon_publie");
    expect(faqFind.mock.calls[0]![0].where).toEqual({ status: "published" });
  });

  it("autres pages : FAQ publiée + termes du glossaire + titres des guides", async () => {
    faqFind.mockResolvedValue([{ questionFr: "Q ?", slug: "q" }]);
    const pages = await lireAutresPages();
    expect(pages.filter((p) => p.genre === "faq")).toHaveLength(1);
    expect(pages.some((p) => p.genre === "glossaire")).toBe(true);
    expect(pages.filter((p) => p.genre === "guide").map((p) => p.titre)).toEqual(titresDesGuides());
  });

  it("un titre égal à un terme du glossaire est un doublon", async () => {
    const [terme] = (await lireAutresPages()).filter((p) => p.genre === "glossaire");
    const d = await chercherDoublonSujet({ titre: terme!.titre, jobId: "j1", jobCreeLe: AVANT });
    expect(d?.code).toBe("doublon_publie");
  });

  it("FAQ illisible : échec ouvert, les articles restent contrôlés", async () => {
    faqFind.mockRejectedValue(new Error("base"));
    articlesFind.mockResolvedValue([{ title: "Budget IA : le dossier", slug: "budget-ia" }]);
    const d = await chercherDoublonSujet({
      titre: "Budget IA : le dossier",
      jobId: "j1",
      jobCreeLe: AVANT,
    });
    expect(d?.code).toBe("doublon_publie");
  });

  it("doublon d'un job en file : trouvé ; le job lui-même et les plus récents sont exclus par la requête", async () => {
    jobsFind.mockResolvedValue([{ inputPayload: { title: "Budget IA : le dossier" } }]);
    const d = await chercherDoublonSujet({
      titre: "Budget IA : le dossier",
      jobId: "j1",
      jobCreeLe: AVANT,
    });
    expect(d?.code).toBe("doublon_en_file");
    const where = jobsFind.mock.calls[0]![0].where;
    expect(where.id).toEqual({ not: "j1" });
    expect(where.createdAt).toEqual({ lt: AVANT });
    expect(where.status.in).toEqual(
      expect.arrayContaining(["queued", "running", "needs_review", "approved", "publishing"]),
    );
    expect(where.status.in).not.toContain("published");
  });

  it("les news RSS en file (rssTitle) comptent aussi", async () => {
    jobsFind.mockResolvedValue([{ inputPayload: { rssTitle: "Budget IA : le dossier" } }]);
    const d = await chercherDoublonSujet({
      titre: "Budget IA : le dossier",
      jobId: "j1",
      jobCreeLe: AVANT,
    });
    expect(d?.code).toBe("doublon_en_file");
  });

  it("sujet distinct : null", async () => {
    articlesFind.mockResolvedValue([{ title: "Autre chose", slug: "autre" }]);
    expect(
      await chercherDoublonSujet({
        titre: "Budget IA : le dossier",
        jobId: "j1",
        jobCreeLe: AVANT,
      }),
    ).toBeNull();
  });

  it("panne de lecture : échec ouvert (null), jamais une exception", async () => {
    articlesFind.mockRejectedValue(new Error("db"));
    expect(
      await chercherDoublonSujet({ titre: "x y z w", jobId: "j1", jobCreeLe: AVANT }),
    ).toBeNull();
  });
});

describe("branchement : le contrôle est posé aux bons endroits, dans le bon ordre", () => {
  const racine = join(__dirname, "../../../../..");
  const lire = (f: string) => readFileSync(join(racine, f), "utf8");

  it("rédaction : après le dedup pré-IA, AVANT le générateur payant", () => {
    const s = lire("src/server/queue/workers/content-gen-worker.ts");
    const garde = s.indexOf("chercherDoublonSujet({");
    expect(garde).toBeGreaterThan(s.indexOf("await checkDedup({"));
    expect(garde).toBeGreaterThan(-1);
    expect(garde).toBeLessThan(s.indexOf("const generator = getGenerator(contentType)"));
    expect(s.slice(garde, garde + 1200)).toContain('status: "cancelled"');
  });

  it("publication : après le contrôle du slug, AVANT toute écriture d'article", () => {
    const s = lire("src/server/queue/workers/content-publish-worker.ts");
    const garde = s.indexOf("chercherDoublonSujet({");
    expect(garde).toBeGreaterThan(s.indexOf("[doublon de slug]"));
    expect(garde).toBeLessThan(s.indexOf("prisma.$transaction"));
    expect(s.slice(garde, garde + 1800)).toContain('status: "cancelled"');
  });

  it("choix du sujet : le port réel lit les contenus en file", () => {
    expect(lire("src/server/content-gen/plan-365/plan-365-io.ts")).toContain(
      "contenusEnFile: () => lireContenusEnFile({})",
    );
  });

  it("le générateur lit le plan complet (liste prioritaire + plan 365)", () => {
    const s = lire("src/server/queue/workers/content-orchestrator-worker.ts");
    expect(s).toMatch(
      /tickPlan365\(\s*creerPortsPlan365\(getContentGenQueue\(\)\),\s*PLAN_COMPLET,/,
    );
  });
});

describe("chercherDoublonSujet — surPanne « lever » (rejeu à la publication)", () => {
  const args = { titre: "Budget IA : le dossier", jobId: "j1", jobCreeLe: AVANT } as const;

  it("lecture en panne : lève, au lieu de répondre « aucun doublon »", async () => {
    articlesFind.mockRejectedValue(new Error("base"));
    await expect(chercherDoublonSujet({ ...args, surPanne: "lever" })).rejects.toThrow("base");
    await expect(chercherDoublonSujet(args)).resolves.toBeNull();
  });

  it("FAQ illisible en mode « refuser » : lève aussi", async () => {
    faqFind.mockRejectedValue(new Error("faq"));
    await expect(chercherDoublonSujet({ ...args, surPanne: "lever" })).rejects.toThrow("faq");
  });
});

describe("chercherDoublonSujet — exclureArticleId (rejeu d'un rafraîchissement)", () => {
  const args = { titre: "Budget IA : le dossier", jobId: "j1", jobCreeLe: AVANT } as const;

  it("avec exclureArticleId : l'article rafraîchi est écarté de la lecture", async () => {
    await chercherDoublonSujet({ ...args, exclureArticleId: "art-1" });
    expect(articlesFind.mock.calls[0]![0].where.articleId).toEqual({ not: "art-1" });
  });

  it("sans lui : le where est exactement celui d'avant", async () => {
    await chercherDoublonSujet(args);
    expect(articlesFind.mock.calls[0]![0].where).toStrictEqual({
      locale: "fr",
      article: { status: "published" },
    });
  });
});
