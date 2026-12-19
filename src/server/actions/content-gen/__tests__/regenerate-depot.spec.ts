// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  articleFind: vi.fn(),
  articleMany: vi.fn(),
  jobFind: vi.fn(),
  jobFindFirst: vi.fn(),
  jobCreate: vi.fn(),
  jobFindUniqueKey: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: { findUnique: h.articleFind, findMany: h.articleMany },
    contentGenJob: {
      findUnique: h.jobFind,
      findFirst: h.jobFindFirst,
      create: h.jobCreate,
    },
  },
}));
vi.mock("../_auth", () => ({ requireAdmin: vi.fn().mockResolvedValue({ userId: "u1" }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("bullmq", () => ({ Queue: vi.fn() }));
vi.mock("@/server/content-gen/depot/depot", () => ({ CREATEUR_DEPOT: "depot-manuel" }));

import { regenerateArticle, regenerateTier1Corpus } from "../regenerate";

const art = (id: string, job: string) => ({
  id,
  status: "published",
  generatedByJobId: job,
  searchIntent: "informational",
  translations: [{ slug: `s-${id}`, title: `T ${id}` }],
});
const source = (createdBy: string) => ({
  contentType: "blog_article",
  targetSearchIntent: "informational",
  targetLocale: "fr",
  anchorVilleSlug: null,
  anchorRegionSlug: null,
  anchorDepartementCode: null,
  templateId: null,
  serviceSector: null,
  campaignId: null,
  primaryProvider: "openai",
  fallbackProvider: "anthropic",
  inputPayload: { title: "T" },
  createdBy,
});

beforeEach(() => {
  Object.values(h).forEach((m) => m.mockReset());
  h.jobFindFirst.mockResolvedValue(null);
  h.jobCreate.mockResolvedValue({ id: "new-job" });
  h.jobFind.mockImplementation(async (a: { where: { id?: string; idempotencyKey?: string } }) =>
    a.where.idempotencyKey ? null : source(a.where.id === "j-depot" ? "depot-manuel" : "u1"),
  );
});

describe("regenerate — article rédigé par un humain (F130)", () => {
  it("refuse AVANT toute création de job, message en français", async () => {
    h.articleFind.mockResolvedValue(art("a1", "j-depot"));
    const r = await regenerateArticle("a1");
    expect(r.ok).toBe(false);
    expect(r.skippedReason).toMatch(/rédigé par un humain/);
    expect(h.jobCreate).not.toHaveBeenCalled();
    expect(h.jobFind.mock.calls[0]![0].select.createdBy).toBe(true);
  });
  it("article généré par l'IA : régénération normale", async () => {
    h.articleFind.mockResolvedValue(art("a2", "j-ia"));
    const r = await regenerateArticle("a2");
    expect(r.ok).toBe(true);
    expect(h.jobCreate).toHaveBeenCalledTimes(1);
  });
  it("le lot écarte l'article déposé à la main et continue", async () => {
    h.articleMany.mockResolvedValue([{ id: "a1" }, { id: "a2" }]);
    h.articleFind.mockImplementation(async (a: { where: { id: string } }) =>
      a.where.id === "a1" ? art("a1", "j-depot") : art("a2", "j-ia"),
    );
    const r = await regenerateTier1Corpus({ limit: 2 });
    expect(r.requested).toBe(2);
    expect(r.enqueued).toBe(1);
    expect(r.skipped).toBe(1);
    expect(h.jobCreate).toHaveBeenCalledTimes(1);
  });
});
