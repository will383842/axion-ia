import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  articleFindUnique: vi.fn(),
  jobFindUnique: vi.fn(),
  loadView: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: { findUnique: h.articleFindUnique },
    contentGenJob: {
      findUnique: h.jobFindUnique,
      findFirst: async () => null,
      findMany: async () => [],
    },
    contentGenConfig: { findUnique: async () => null },
  },
}));
vi.mock("@/server/content-gen/plan-365/plan-complet", () => ({
  PLAN_COMPLET: [
    { id: "G01", question: "Guide ?", motCle: "k", jourCible: "2027-01-05", modele: "guide" },
    { id: "N01", question: "Actu ?", motCle: "k", jourCible: "2027-01-06", modele: "actualite" },
  ],
}));
vi.mock("@/server/content-gen/blog/loader", () => ({
  loadBlogArticleForView: (...a: unknown[]) => h.loadView(...a),
  chargerTypeContenu: async () => "blog_guide",
}));

import { gabaritPourType } from "@/server/content-gen/blog/gabarits";
import { lireFiche } from "../lire-fiche";

describe("lireFiche", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sujet prévu : guide par défaut, actualité si le modèle l'est, inconnu : null", async () => {
    expect(await lireFiche({ genre: "s", id: "G01" })).toMatchObject({ famille: "guide" });
    expect(await lireFiche({ genre: "s", id: "N01" })).toMatchObject({ famille: "actualite" });
    expect(await lireFiche({ genre: "s", id: "ZZ" })).toBeNull();
  });

  it("article publié : famille « ville » lue sur le job lié", async () => {
    h.articleFindUnique.mockResolvedValue({
      id: "a1",
      isNews: false,
      templateVariant: null,
      status: "published",
      generatedByJobId: "job-v",
      translations: [{ slug: "mon-article" }],
    });
    h.loadView.mockResolvedValue({
      title: "T",
      body: "<p>Corps</p>",
      excerpt: "",
      metaDescription: "",
      directAnswer: null,
    });
    h.jobFindUnique.mockResolvedValue({ contentType: "landing_ville", anchorVilleSlug: "lyon" });
    const f = await lireFiche({ genre: "a", id: "a1" });
    expect(h.jobFindUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "job-v" } }),
    );
    expect(f).toMatchObject({ genre: "a", famille: "ville" });
  });

  it("une panne de la base remonte (jamais transformée en « introuvable »)", async () => {
    h.articleFindUnique.mockRejectedValue(new Error("base indisponible"));
    await expect(lireFiche({ genre: "a", id: "a1" })).rejects.toThrow("base indisponible");
  });

  describe("gabarit de l'aperçu = gabarit de la page publique", () => {
    const jobA = (inputPayload: unknown) => ({
      id: "j1",
      status: "completed",
      contentType: "blog_from_title",
      anchorVilleSlug: null,
      inputPayload,
      createdAt: new Date("2026-12-01T00:00:00Z"),
      outputJsonRaw: { title: "T", body: "<p>Corps</p>" },
      reviewQueue: null,
    });

    it("job « à relire » avec modèle 2027 « faq » : gabarit faq", async () => {
      h.jobFindUnique.mockResolvedValue(jobA({ plan365: { typeDuTitre: 1, modele: "faq" } }));
      expect(await lireFiche({ genre: "j", id: "j1" })).toMatchObject({ gabarit: "faq" });
    });

    it("job sans modèle : gabarit du type, comme avant", async () => {
      h.jobFindUnique.mockResolvedValue(jobA({}));
      expect(await lireFiche({ genre: "j", id: "j1" })).toMatchObject({
        gabarit: gabaritPourType("blog_from_title", "<p>Corps</p>"),
      });
    });

    it("article publié : le modèle du job lié l'emporte", async () => {
      h.articleFindUnique.mockResolvedValue({
        id: "a1",
        isNews: false,
        templateVariant: null,
        status: "published",
        generatedByJobId: "job-m",
        translations: [{ slug: "mon-article" }],
      });
      h.loadView.mockResolvedValue({
        title: "T",
        body: "<p>Corps</p>",
        excerpt: "",
        metaDescription: "",
        directAnswer: null,
      });
      h.jobFindUnique.mockResolvedValue({
        contentType: "blog_from_title",
        anchorVilleSlug: null,
        inputPayload: { plan365: { typeDuTitre: 1, modele: "faq" } },
      });
      expect(await lireFiche({ genre: "a", id: "a1" })).toMatchObject({ gabarit: "faq" });
    });
  });

  describe("où relancer un article en panne", () => {
    const job = (e: Record<string, unknown>) => ({
      id: "j1",
      status: "failed",
      contentType: "blog_from_title",
      anchorVilleSlug: null,
      inputPayload: {},
      idempotencyKey: "campagne:x",
      createdAt: new Date(),
      startedAt: null,
      completedAt: null,
      campaignId: "c1",
      campaign: { status: "running", archivedAt: null },
      outputJsonRaw: null,
      reviewQueue: null,
      ...e,
    });
    const vieux = new Date("2020-01-01T00:00:00Z");

    it.each([
      ["récent", {}, { sorte: "en-panne" }],
      ["sujet du plan", { idempotencyKey: "plan365:v1:E01" }, { sorte: "rythme" }],
      ["ancien, avec campagne", { createdAt: vieux }, { sorte: "campagne", campagneId: "c1" }],
      [
        "ancien, sans campagne",
        { createdAt: vieux, campaignId: null, campaign: null },
        { sorte: "non" },
      ],
      [
        "campagne en pause",
        { campaign: { status: "paused", archivedAt: null } },
        { sorte: "campagne-en-pause", campagneId: "c1" },
      ],
      [
        "campagne annulée",
        { campaign: { status: "cancelled", archivedAt: null } },
        { sorte: "non" },
      ],
      ["page de ville", { contentType: "landing_ville" }, { sorte: "non" }],
    ])("%s", async (_nom, e, attendu) => {
      h.jobFindUnique.mockResolvedValue(job(e));
      expect(await lireFiche({ genre: "j", id: "j1" })).toMatchObject({ relance: attendu });
    });
  });
});
