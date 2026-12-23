import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  articleFindMany: vi.fn(),
  jobFindMany: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: { findMany: h.articleFindMany },
    contentGenJob: { findMany: h.jobFindMany },
    contentGenConfig: { findUnique: async () => null },
  },
}));
vi.mock("@/server/content-gen/plan-365/plan-complet", () => ({ PLAN_COMPLET: [] }));

import { lireCalendrier } from "../calendrier-io";

const PUBLIE = new Date("2026-12-16T10:00:00Z");

function article(id: string, generatedByJobId: string | null) {
  return {
    id,
    publishedAt: PUBLIE,
    isNews: false,
    generatedByJobId,
    translations: [{ title: `Titre ${id}` }],
  };
}

describe("lireCalendrier", () => {
  beforeEach(() => vi.clearAllMocks());

  it("un article publié lié à un job de type ville est classé ville", async () => {
    h.articleFindMany.mockResolvedValue([article("a1", "job-v"), article("a2", "job-g")]);
    h.jobFindMany.mockResolvedValue([
      { id: "job-v", contentType: "landing_ville", anchorVilleSlug: "lyon" },
      { id: "job-g", contentType: "blog_guide", anchorVilleSlug: null },
    ]);
    const jours = await lireCalendrier("2026-12-14", "2026-12-20");
    const els = jours.find((j) => j.jour === "2026-12-16")!.elements;
    expect(els.find((e) => e.cle === "a-a1")!.famille).toBe("ville");
    expect(els.find((e) => e.cle === "a-a2")!.famille).toBe("guide");
  });

  it("sans job lié : repli actuel (guide, ou actualité si isNews)", async () => {
    h.articleFindMany.mockResolvedValue([
      article("a3", null),
      { ...article("a4", "job-disparu"), isNews: true },
    ]);
    h.jobFindMany.mockResolvedValue([]);
    const jours = await lireCalendrier("2026-12-14", "2026-12-20");
    const els = jours.find((j) => j.jour === "2026-12-16")!.elements;
    expect(els.find((e) => e.cle === "a-a3")!.famille).toBe("guide");
    expect(els.find((e) => e.cle === "a-a4")!.famille).toBe("actualite");
  });

  it("une panne de base remonte à l'appelant", async () => {
    h.articleFindMany.mockRejectedValue(new Error("base absente"));
    h.jobFindMany.mockResolvedValue([]);
    await expect(lireCalendrier("2026-12-14", "2026-12-20")).rejects.toThrow("base absente");
  });
});
