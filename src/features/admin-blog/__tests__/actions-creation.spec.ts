/**
 * Lot B : création d'article (porte), date future, anglais facultatif.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.fn();
const articleFindUniqueMock = vi.fn();
const porteMock = vi.fn();
const pingMock = vi.fn();
const enqueueMock = vi.fn(async () => undefined);
const transactionMock = vi.fn();

const ID_EXISTANT = "11111111-1111-4111-8111-111111111111";

const tx = {
  article: {
    update: vi.fn(async () => ({ id: ID_EXISTANT })),
    create: vi.fn(async (a: { data: { id?: string } }) => ({ id: a.data.id ?? "genere-par-base" })),
  },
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
vi.mock("@/lib/indexnow", () => ({ pingIndexNow: (...a: unknown[]) => pingMock(...a) }));
vi.mock("@/server/content-gen/indexing/enqueue", () => ({
  enqueueIndexingForUrls: (...a: unknown[]) => enqueueMock(...(a as [])),
}));
vi.mock("@/server/content-gen/porte-qualite-mise-a-jour-io", () => ({
  controlerMiseAJourPorte: (e: unknown, m: unknown) => porteMock(e, m),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { upsertArticleAction } from "@/features/admin-blog/actions";

const INIT = { ok: false as const, error: "" };
const ILYA = () => new Date(Date.now() - 3600_000).toISOString().slice(0, 16);

function form(o: Record<string, string> = {}): FormData {
  const fd = new FormData();
  const base: Record<string, string> = {
    status: "draft",
    fr_title: "Titre FR",
    fr_slug: "titre-fr",
    fr_body_html: "<p>Corps FR</p>",
    en_title: "Title EN",
    en_slug: "title-en",
    en_body_html: "<p>Body EN</p>",
    ...o,
  };
  for (const [k, v] of Object.entries(base)) if (v !== "") fd.set(k, v);
  return fd;
}
const EN_VIDE = { en_title: "", en_slug: "", en_body_html: "<p></p>" };

beforeEach(() => {
  vi.clearAllMocks();
  authMock.mockResolvedValue({ user: { id: "u1", role: "admin" } });
  porteMock.mockResolvedValue({ action: "autoriser" });
  articleFindUniqueMock.mockResolvedValue(null);
});

describe("création publiée : porte", () => {
  it("porte qui retient : refus rendu, aucune transaction", async () => {
    porteMock.mockResolvedValue({ action: "retenir", raison: "Doctrine non respectée." });
    const r = await upsertArticleAction(INIT, form({ status: "published", publishedAt: ILYA() }));
    expect(r).toEqual({ ok: false, error: "Doctrine non respectée." });
    expect(transactionMock).not.toHaveBeenCalled();
    expect(tx.article.create).not.toHaveBeenCalled();
  });

  it("porte qui autorise : l'id contrôlé est l'id créé", async () => {
    const r = await upsertArticleAction(INIT, form({ status: "published", publishedAt: ILYA() }));
    expect(porteMock).toHaveBeenCalledTimes(1);
    const [entree, mode] = porteMock.mock.calls[0] as [Record<string, unknown>, string];
    expect(mode).toBe("manuel");
    expect(entree.corpsDejaPublie).toBeNull();
    expect(entree.miseAJourDeLaPageProprietaire).toBe(false);
    expect(typeof entree.articleId).toBe("string");
    const crees = tx.article.create.mock.calls as unknown as Array<[{ data: { id?: string } }]>;
    expect(crees[0]![0].data.id).toBe(entree.articleId);
    expect(r).toMatchObject({ ok: true, created: true, id: entree.articleId });
  });

  it("brouillon neuf : porte non appelée", async () => {
    const r = await upsertArticleAction(INIT, form({ status: "draft" }));
    expect(porteMock).not.toHaveBeenCalled();
    expect(r).toMatchObject({ ok: true, created: true });
  });

  it("lot F2 : la version écrite (updatedAt) est renvoyée pour l'enregistrement suivant", async () => {
    const ecrit = new Date("2026-12-18T10:00:00.000Z");
    tx.article.update.mockResolvedValueOnce({ id: ID_EXISTANT, updatedAt: ecrit } as never);
    articleFindUniqueMock.mockResolvedValue({ updatedAt: ecrit, isNews: false, translations: [] });
    const r = await upsertArticleAction(INIT, form({ id: ID_EXISTANT }));
    expect(r).toMatchObject({ ok: true, created: false, updatedAt: "2026-12-18T10:00:00.000Z" });
  });
});

describe("date future", () => {
  const MSG =
    "La publication programmée n'existe pas encore. Choisissez une date passée, ou enregistrez en brouillon. Rien n'a été enregistré.";
  it("publié à J+1 : refus, aucune écriture, aucun IndexNow", async () => {
    const demain = new Date(Date.now() + 86400_000).toISOString().slice(0, 16);
    const r = await upsertArticleAction(INIT, form({ status: "published", publishedAt: demain }));
    expect(r).toEqual({ ok: false, error: MSG, champ: "publishedAt" });
    expect(transactionMock).not.toHaveBeenCalled();
    expect(porteMock).not.toHaveBeenCalled();
    expect(pingMock).not.toHaveBeenCalled();
  });
  it("brouillon daté du futur : permis", async () => {
    const demain = new Date(Date.now() + 86400_000).toISOString().slice(0, 16);
    const r = await upsertArticleAction(INIT, form({ status: "draft", publishedAt: demain }));
    expect(r).toMatchObject({ ok: true });
  });
  it("heure de Paris récente : acceptée (pas de décalage de fuseau)", async () => {
    const { versSaisieParis } = await import("@/features/admin-blog/date-paris");
    const saisie = versSaisieParis(new Date(Date.now() - 10 * 60_000));
    const r = await upsertArticleAction(INIT, form({ status: "published", publishedAt: saisie }));
    expect(r).toMatchObject({ ok: true });
  });
  it("date invalide : refusée, rien d'écrit", async () => {
    const r = await upsertArticleAction(
      INIT,
      form({ status: "published", publishedAt: "2026-02-31T10:00" }),
    );
    expect(r.ok).toBe(false);
    expect(transactionMock).not.toHaveBeenCalled();
  });
});

describe("anglais facultatif", () => {
  it("EN vide : succès, seule la traduction FR est écrite, aucune adresse /en", async () => {
    const r = await upsertArticleAction(
      INIT,
      form({ status: "published", publishedAt: ILYA(), ...EN_VIDE }),
    );
    expect(r).toMatchObject({ ok: true });
    const locales = (
      tx.articleTranslation.upsert.mock.calls as unknown as Array<[{ create: { locale: string } }]>
    ).map((c) => c[0].create.locale);
    expect(locales).toEqual(["fr"]);
    const urls = (pingMock.mock.calls[0]?.[0] ?? []) as string[];
    expect(urls.length).toBe(1);
    expect(urls.some((u) => u.includes("/en/"))).toBe(false);
  });

  it("EN complet, publié : upsert fr et en, deux adresses envoyées à IndexNow", async () => {
    const r = await upsertArticleAction(INIT, form({ status: "published", publishedAt: ILYA() }));
    expect(r).toMatchObject({ ok: true });
    const locales = (
      tx.articleTranslation.upsert.mock.calls as unknown as Array<[{ create: { locale: string } }]>
    ).map((c) => c[0].create.locale);
    expect(locales).toEqual(["fr", "en"]);
    const urls = (pingMock.mock.calls[0]?.[0] ?? []) as string[];
    expect(urls).toHaveLength(2);
    expect(urls[0]).toMatch(/\/fr\/blog\/titre-fr$/);
    expect(urls[1]).toMatch(/\/en\/blog\/title-en$/);
  });

  it("EN vide alors qu'une traduction existe : aucune écriture ni suppression EN", async () => {
    articleFindUniqueMock.mockResolvedValue({
      isNews: false,
      translations: [
        { locale: "fr", slug: "titre-fr", body: "<p>Ancien</p>" },
        { locale: "en", slug: "old-en", body: "<p>Old</p>" },
      ],
    });
    const r = await upsertArticleAction(
      INIT,
      form({ id: ID_EXISTANT, status: "published", publishedAt: ILYA(), ...EN_VIDE }),
    );
    expect(r).toMatchObject({ ok: true });
    const locales = (
      tx.articleTranslation.upsert.mock.calls as unknown as Array<[{ create: { locale: string } }]>
    ).map((c) => c[0].create.locale);
    expect(locales).toEqual(["fr"]);
    expect(tx.articleSlugHistory.create).not.toHaveBeenCalled();
    expect(enqueueMock).not.toHaveBeenCalled();
    const urls = (pingMock.mock.calls[0]?.[0] ?? []) as string[];
    expect(urls.some((u) => u.includes("/en/"))).toBe(false);
  });

  it("EN partiel : message exact, rien d'écrit", async () => {
    const r = await upsertArticleAction(
      INIT,
      form({ en_title: "Only a title", en_slug: "", en_body_html: "<p></p>" }),
    );
    expect(r).toEqual({
      ok: false,
      error:
        "La version anglaise est incomplète : remplissez le titre, l'adresse et le texte, ou videz tous les champs anglais.",
      champ: "en_slug",
      onglet: "en",
    });
    expect(transactionMock).not.toHaveBeenCalled();
  });
});
