/**
 * F131 — l'action n'écrit la photo (URL + crédit + alt) que si l'URL change, et refuse sans crédit.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.fn();
const articleFindUniqueMock = vi.fn();
const transactionMock = vi.fn();
const ID = "11111111-1111-4111-8111-111111111111";
const tx = {
  article: { update: vi.fn(async () => ({ id: ID })), create: vi.fn(async () => ({ id: "n" })) },
  articleSlugHistory: { create: vi.fn(async () => undefined) },
  articleTranslation: { upsert: vi.fn(async () => undefined) },
  articleTagOnArticle: {
    deleteMany: vi.fn(async () => undefined),
    createMany: vi.fn(async () => undefined),
  },
  activityLog: { create: vi.fn(async () => undefined) },
};

vi.mock("@/auth", () => ({ auth: () => authMock() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: { findUnique: (a: unknown) => articleFindUniqueMock(a) },
    $transaction: (fn: (t: typeof tx) => unknown) => {
      transactionMock();
      return fn(tx);
    },
  },
}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.7" }));
vi.mock("@/lib/admin-path", () => ({ adminPath: (_l: string, p: string) => `/fr/console/${p}` }));
vi.mock("@/lib/indexnow", () => ({ pingIndexNow: vi.fn() }));
vi.mock("@/server/content-gen/indexing/enqueue", () => ({
  enqueueIndexingForUrls: vi.fn(async () => undefined),
}));
vi.mock("@/server/content-gen/porte-qualite-mise-a-jour-io", () => ({
  controlerMiseAJourPorte: async () => ({ action: "autoriser" }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { upsertArticleAction } from "@/features/admin-blog/actions";

const INIT = { ok: false as const, error: "" };
const ANCIENNE = "https://images.unsplash.com/ancienne?w=1200";
const NOUVELLE = "https://images.unsplash.com/nouvelle?w=1200";

function form(o: Record<string, string>): FormData {
  const fd = new FormData();
  const base: Record<string, string> = {
    id: ID,
    status: "draft",
    fr_title: "Titre FR",
    fr_slug: "titre-fr",
    fr_body_html: "<p>Corps FR</p>",
    ...o,
  };
  for (const [k, v] of Object.entries(base)) if (v !== "") fd.set(k, v);
  return fd;
}
function donneesEcrites(): Record<string, unknown> {
  const appels = tx.article.update.mock.calls as unknown as Array<
    [{ data: Record<string, unknown> }]
  >;
  return appels[0]![0].data;
}

beforeEach(() => {
  vi.clearAllMocks();
  authMock.mockResolvedValue({ user: { id: "u1", role: "admin" } });
  articleFindUniqueMock.mockResolvedValue({
    featuredImage: ANCIENNE,
    updatedAt: new Date(),
    isNews: false,
    translations: [],
  });
});

describe("photo de couverture", () => {
  it("URL Unsplash changée sans crédit : refus clair, rien d'enregistré", async () => {
    const r = await upsertArticleAction(INIT, form({ featuredImage: NOUVELLE }));
    expect(r).toMatchObject({ ok: false });
    expect((r as { error: string }).error).toContain("photographe");
    expect(transactionMock).not.toHaveBeenCalled();
    expect(tx.article.update).not.toHaveBeenCalled();
  });

  it("URL Unsplash changée avec crédit : URL, photographe, lien et alt écrits ensemble", async () => {
    const r = await upsertArticleAction(
      INIT,
      form({
        featuredImage: NOUVELLE,
        featuredImagePhotographerName: "Jeanne Martin",
        featuredImagePhotographerUrl: "https://unsplash.com/@jeanne",
        featuredImageAltFr: "Une équipe relit un document.",
      }),
    );
    expect(r).toMatchObject({ ok: true });
    expect(donneesEcrites()).toMatchObject({
      featuredImage: NOUVELLE,
      featuredImagePhotographerName: "Jeanne Martin",
      featuredImagePhotographerUrl: "https://unsplash.com/@jeanne",
      featuredImageAltFr: "Une équipe relit un document.",
    });
  });

  it("URL inchangée sans crédit : enregistrable, aucun champ photo n'est touché", async () => {
    const r = await upsertArticleAction(INIT, form({ featuredImage: ANCIENNE }));
    expect(r).toMatchObject({ ok: true });
    const data = donneesEcrites();
    for (const cle of [
      "featuredImage",
      "featuredImageAltFr",
      "featuredImagePhotographerName",
      "featuredImagePhotographerUrl",
    ]) {
      expect(data).not.toHaveProperty(cle);
    }
  });

  it("URL non Unsplash : l'ancien crédit et l'ancien alt sont vidés", async () => {
    const r = await upsertArticleAction(
      INIT,
      form({ featuredImage: "https://exemple.fr/photo.jpg" }),
    );
    expect(r).toMatchObject({ ok: true });
    expect(donneesEcrites()).toMatchObject({
      featuredImage: "https://exemple.fr/photo.jpg",
      featuredImageAltFr: null,
      featuredImagePhotographerName: null,
      featuredImagePhotographerUrl: null,
    });
  });
});
