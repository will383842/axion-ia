// Corrections après relecture : la page publique est rafraîchie après une modification d'article en
// ligne ou une pose de photos, et une adresse déjà prise est dite clairement.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  statut: "published",
  echecEcriture: null as null | { code: string },
  purge: vi.fn(async (..._a: unknown[]) => ({ cheminsRevalides: [] as string[] })),
  pose: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: {
      findUnique: async () => ({
        id: "art-1",
        isNews: false,
        status: h.statut,
        indexationTier: "tier_2_noindex_follow",
        publishedAt: null,
        translations: [{ id: "t1", slug: "mon-guide", body: "x".repeat(80) }],
      }),
    },
    articleTranslation: { findMany: async () => [] },
    $transaction: async () => {
      if (h.echecEcriture) throw Object.assign(new Error("unique"), h.echecEcriture);
    },
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("../_auth", () => ({
  requireAdmin: async () => ({ userId: "u1", role: "admin" }),
  requireAdminWriteRateLimited: async () => ({ userId: "u1", role: "admin" }),
}));
vi.mock("@/server/content-gen/shared/activity-log", () => ({ logActivity: async () => undefined }));
vi.mock("@/server/content-gen/porte-qualite-mise-a-jour-io", () => ({
  controlerMiseAJourPorte: async () => ({ action: "publier" }),
}));
vi.mock("@/server/cache/revalidate-and-purge", () => ({
  MAX_URLS_PAR_PURGE: 30,
  revalidateAndPurge: (...a: unknown[]) => h.purge(...a),
}));
vi.mock("@/server/content-gen/images/backfill-hero", () => ({
  backfillHeroImages: (...a: unknown[]) => h.pose(...a),
  countHeroBackfillTargets: async () => 0,
}));

import { updateArticle } from "../article";
import { runHeroBackfill } from "../hero-backfill";

const saisie = { articleId: "art-1", title: "Un titre", body: "<p>" + "x".repeat(80) + "</p>" };
const chemins = () => h.purge.mock.calls.flatMap((c) => c[0] as string[]);

beforeEach(() => {
  h.statut = "published";
  h.echecEcriture = null;
  h.purge.mockClear();
  vi.stubEnv("UNSPLASH_ACCESS_KEY", "cle-essai");
});

describe("article en ligne enregistré : la vraie page est rafraîchie", () => {
  it("guide compris, avec le cache Cloudflare", async () => {
    expect((await updateArticle(saisie)).ok).toBe(true);
    expect(chemins()).toContain("/fr/guides/mon-guide");
  });

  it("brouillon : aucune purge", async () => {
    h.statut = "draft";
    await updateArticle(saisie);
    expect(h.purge).not.toHaveBeenCalled();
  });

  it("adresse déjà prise : dit clairement", async () => {
    h.echecEcriture = { code: "P2002" };
    const r = await updateArticle({ ...saisie, slug: "prise" });
    expect(r).toEqual({ ok: false, message: expect.stringContaining("déjà prise") });
  });
});

describe("pose de photos", () => {
  it("rafraîchit chaque article modifié, pas les autres", async () => {
    h.pose.mockResolvedValue({
      total: 3,
      updated: 2,
      skipped: 1,
      items: [
        { slug: "un", action: "new" },
        { slug: "deux", action: "replace" },
        { slug: "trois", action: "skip" },
      ],
    });
    await runHeroBackfill({ replaceBank: false });
    expect(chemins()).toContain("/fr/blog/un");
    expect(chemins()).toContain("/fr/guides/deux");
    expect(chemins()).not.toContain("/fr/blog/trois");
    for (const appel of h.purge.mock.calls) {
      expect((appel[0] as string[]).length).toBeLessThanOrEqual(30);
    }
  });
});
