import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  article: vi.fn(),
  jobFind: vi.fn(),
  jobFindFirst: vi.fn(),
  jobCreate: vi.fn(),
  jobUpdateMany: vi.fn(),
  add: vi.fn(),
}));

vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("../_auth", () => ({ requireAdmin: async () => ({ userId: "u1" }) }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: { findUnique: (a: unknown) => m.article(a) },
    contentGenJob: {
      findUnique: (a: unknown) => m.jobFind(a),
      findFirst: (a: unknown) => m.jobFindFirst(a),
      create: (a: unknown) => m.jobCreate(a),
      updateMany: (a: unknown) => m.jobUpdateMany(a),
    },
  },
}));
vi.mock("bullmq", async (importOriginal) => ({
  ...(await importOriginal<typeof import("bullmq")>()),
  Queue: class {
    add = m.add;
  },
}));

import { regenerateArticle } from "../regenerate";

const article = {
  id: "art1",
  status: "published",
  generatedByJobId: "src1",
  searchIntent: "informational",
  translations: [{ slug: "mon-slug", title: "Mon titre" }],
};
const jobCampagne = (outputJsonRaw: unknown) => ({
  contentType: "blog_article",
  targetSearchIntent: "informational",
  targetLocale: "fr",
  anchorVilleSlug: null,
  anchorRegionSlug: null,
  anchorDepartementCode: null,
  templateId: null,
  serviceSector: null,
  campaignId: "c1",
  primaryProvider: "openai",
  fallbackProvider: "anthropic",
  inputPayload: { slotIndex: 2 },
  outputJsonRaw,
});

describe("regenerateArticle — sujet et envoi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env["REDIS_URL"] = "redis://127.0.0.1:6379";
    m.article.mockResolvedValue(article);
    m.jobFindFirst.mockResolvedValue(null);
    m.jobCreate.mockResolvedValue({ id: "new1" });
    m.jobUpdateMany.mockResolvedValue({ count: 1 });
    m.add.mockResolvedValue(undefined);
    m.jobFind.mockImplementation(async (a: { where: { id?: string } }) =>
      a.where.id === "src1"
        ? jobCampagne({ contexteGeneration: { resolvedKeyword: "ia btp" } })
        : null,
    );
  });

  it("campagne en pause : refus clair avant toute écriture", async () => {
    m.jobFind.mockImplementation(async (a: { where: { id?: string } }) =>
      a.where.id === "src1"
        ? { ...jobCampagne({}), campaign: { status: "paused", archivedAt: null } }
        : null,
    );
    const r = await regenerateArticle("art1");
    expect(r).toMatchObject({
      ok: false,
      skippedReason: "campagne_en_pause",
      message: expect.stringContaining("Reprenez d'abord la campagne"),
    });
    expect(m.jobCreate).not.toHaveBeenCalled();
    expect(m.add).not.toHaveBeenCalled();
  });

  it("campagne avec mot-clé résolu : le refresh le porte dans primaryKeyword", async () => {
    const r = await regenerateArticle("art1");
    expect(r.ok).toBe(true);
    const data = m.jobCreate.mock.calls[0]![0].data;
    expect(data.inputPayload.primaryKeyword).toBe("ia btp");
    expect(m.add.mock.calls[0]![1].inputPayload.primaryKeyword).toBe("ia btp");
  });

  it("campagne sans mot-clé résolu : titre français", async () => {
    m.jobFind.mockImplementation(async (a: { where: { id?: string } }) =>
      a.where.id === "src1" ? jobCampagne(null) : null,
    );
    await regenerateArticle("art1");
    expect(m.jobCreate.mock.calls[0]![0].data.inputPayload.primaryKeyword).toBe("Mon titre");
  });

  it("aucun sujet : refus lisible, aucun job créé", async () => {
    m.jobFind.mockImplementation(async (a: { where: { id?: string } }) =>
      a.where.id === "src1" ? jobCampagne(null) : null,
    );
    m.article.mockResolvedValue({ ...article, translations: [{ slug: "s", title: "" }] });
    // job dérivé non utilisé : le job source existe, sans mot-clé ni titre
    const r = await regenerateArticle("art1");
    expect(r.ok).toBe(false);
    expect(r.skippedReason).toBe("sujet_introuvable");
    expect(r.message).toMatch(/sujet/);
    expect(m.jobCreate).not.toHaveBeenCalled();
    expect(m.add).not.toHaveBeenCalled();
  });

  it.each([
    [{ status: "cancelled", archivedAt: null }, undefined],
    [{ status: "paused", archivedAt: new Date() }, undefined],
    [{ status: "running", archivedAt: null }, "c1"],
    [{ status: "completed", archivedAt: null }, "c1"],
  ])("campagne %o : article publié régénérable (détaché si fermée)", async (campaign, attendu) => {
    m.jobFind.mockImplementation(async (a: { where: { id?: string } }) =>
      a.where.id === "src1" ? { ...jobCampagne(null), campaign } : null,
    );
    const r = await regenerateArticle("art1");
    expect(r.ok).toBe(true);
    expect(m.jobCreate.mock.calls[0]![0].data.campaignId).toBe(attendu);
    expect(m.add).toHaveBeenCalledTimes(1);
  });

  it("queue.add lève : le job passe failed (jamais supprimé), refus lisible", async () => {
    m.add.mockRejectedValue(new Error("ECONNREFUSED"));
    const r = await regenerateArticle("art1");
    expect(r.ok).toBe(false);
    expect(r.skippedReason).toBe("envoi_file_echoue");
    expect(r.message).toBeTruthy();
    const arg = m.jobUpdateMany.mock.calls[0]![0];
    expect(arg.where).toEqual({ id: "new1", status: "queued" });
    expect(arg.data.status).toBe("failed");
  });

  it("file absente (REDIS_URL manquant) : le job passe failed", async () => {
    delete process.env["REDIS_URL"];
    vi.resetModules();
    const { regenerateArticle: regen } = await import("../regenerate");
    const r = await regen("art1");
    expect(r.ok).toBe(false);
    expect(r.skippedReason).toBe("file_indisponible");
    expect(m.jobUpdateMany.mock.calls[0]![0].data.status).toBe("failed");
  });
});
