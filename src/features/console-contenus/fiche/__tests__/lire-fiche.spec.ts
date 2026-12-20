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
});
