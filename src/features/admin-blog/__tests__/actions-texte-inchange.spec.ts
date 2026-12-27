/**
 * Changer la photo d'un article publié ne recontrôle pas un texte déjà en ligne et inchangé.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.fn();
const articleFindUniqueMock = vi.fn();
const transactionMock = vi.fn();
const porteMock = vi.fn();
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
  controlerMiseAJourPorte: (e: unknown, m: unknown) => porteMock(e, m),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { upsertArticleAction } from "@/features/admin-blog/actions";

const INIT = { ok: false as const, error: "" };
const ANCIENNE = "https://images.unsplash.com/ancienne?w=1200";
const NOUVELLE = "https://images.unsplash.com/nouvelle?w=1200";
const CREDIT = {
  featuredImagePhotographerName: "Jeanne Martin",
  featuredImagePhotographerUrl: "https://unsplash.com/@jeanne",
  featuredImageAltFr: "Une équipe relit un document.",
};
const CORPS = "<p>Premier paragraphe.</p>\n<p>Second paragraphe.</p>";
const EN_BASE = {
  locale: "fr",
  title: "Titre FR",
  slug: "titre-fr",
  excerpt: null,
  body: CORPS,
  bodyText: "Premier paragraphe. Second paragraphe.",
  metaTitle: null,
  metaDescription: "Description d'origine",
};

function article(status: string, translations: unknown[] = [EN_BASE]) {
  return { status, featuredImage: ANCIENNE, updatedAt: new Date(), isNews: false, translations };
}

function form(o: Record<string, string> = {}): FormData {
  const fd = new FormData();
  const base: Record<string, string> = {
    id: ID,
    status: "published",
    featuredImage: NOUVELLE,
    ...CREDIT,
    fr_title: EN_BASE.title,
    fr_slug: EN_BASE.slug,
    fr_body_html: CORPS,
    fr_metaDescription: EN_BASE.metaDescription,
    ...o,
  };
  for (const [k, v] of Object.entries(base)) if (v !== "") fd.set(k, v);
  return fd;
}

type Upsert = { create: Record<string, unknown>; update: Record<string, unknown> };
function upsertDe(rang = 0): Upsert {
  const appels = tx.articleTranslation.upsert.mock.calls as unknown as Array<[Upsert]>;
  return appels[rang]![0];
}

beforeEach(() => {
  vi.clearAllMocks();
  authMock.mockResolvedValue({ user: { id: "u1", role: "admin" } });
  articleFindUniqueMock.mockResolvedValue(article("published"));
  porteMock.mockResolvedValue({ action: "retenir", raison: "B03 : fait non canonique." });
});

function attendreEnregistreSansPorte(r: unknown) {
  expect(r).toMatchObject({ ok: true });
  expect(porteMock).not.toHaveBeenCalled();
  expect(tx.article.update).toHaveBeenCalled();
  expect(tx.activityLog.create).toHaveBeenCalled();
  const { update } = upsertDe();
  for (const cle of ["body", "bodyJson", "bodyText"]) expect(update).not.toHaveProperty(cle);
}

function attendreRefusParLaPorte(r: unknown) {
  expect(porteMock).toHaveBeenCalledTimes(1);
  expect(r).toEqual({ ok: false, error: "B03 : fait non canonique." });
  expect(transactionMock).not.toHaveBeenCalled();
}

describe("article publié, texte FR inchangé", () => {
  it("photo seule changée : enregistré sans la porte, corps non réécrit", async () => {
    attendreEnregistreSansPorte(await upsertArticleAction(INIT, form()));
  });

  it("corps renvoyé en CRLF : même résultat", async () => {
    const r = await upsertArticleAction(INIT, form({ fr_body_html: CORPS.replace(/\n/g, "\r\n") }));
    attendreEnregistreSansPorte(r);
  });

  it("l'anglais est écrit comme avant, corps compris", async () => {
    const r = await upsertArticleAction(
      INIT,
      form({ en_title: "Title EN", en_slug: "title-en", en_body_html: "<p>Body EN</p>" }),
    );
    expect(r).toMatchObject({ ok: true });
    expect(upsertDe(1).update).toMatchObject({ body: "<p>Body EN</p>", bodyText: null });
  });

  it("photo Unsplash sans crédit : toujours refusée", async () => {
    const r = await upsertArticleAction(
      INIT,
      form({ featuredImagePhotographerName: "", featuredImagePhotographerUrl: "" }),
    );
    expect(r).toMatchObject({ ok: false });
    expect((r as { error: string }).error).toContain("photographe");
    expect(transactionMock).not.toHaveBeenCalled();
  });
});

describe("tous les autres cas gardent le contrôle", () => {
  it("un caractère du corps changé", async () => {
    const r = await upsertArticleAction(INIT, form({ fr_body_html: `${CORPS}.` }));
    attendreRefusParLaPorte(r);
  });

  it("titre seul changé", async () => {
    attendreRefusParLaPorte(await upsertArticleAction(INIT, form({ fr_title: "Titre FR !" })));
  });

  it("méta-description seule changée", async () => {
    const r = await upsertArticleAction(INIT, form({ fr_metaDescription: "Autre description" }));
    attendreRefusParLaPorte(r);
  });

  it.each(["draft", "archived"])("%s qui passe en publié avec un texte identique", async (s) => {
    articleFindUniqueMock.mockResolvedValue(article(s));
    attendreRefusParLaPorte(await upsertArticleAction(INIT, form()));
  });

  it("traduction FR absente en base", async () => {
    articleFindUniqueMock.mockResolvedValue(article("published", []));
    attendreRefusParLaPorte(await upsertArticleAction(INIT, form()));
  });

  it("corps changé et accepté par la porte : corps et texte réécrits", async () => {
    porteMock.mockResolvedValue({ action: "autoriser" });
    const r = await upsertArticleAction(
      INIT,
      form({ fr_body_html: "<p>Nouveau corps.</p>", fr_body_text: "Nouveau corps." }),
    );
    expect(r).toMatchObject({ ok: true });
    expect(upsertDe().update).toMatchObject({
      body: "<p>Nouveau corps.</p>",
      bodyText: "Nouveau corps.",
    });
  });
});
