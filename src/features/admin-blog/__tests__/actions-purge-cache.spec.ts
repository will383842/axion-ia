/**
 * GSC-14 : un article retiré depuis l'ancienne console du blog sort du cache.
 * La purge est SIMULÉE : aucun appel réseau.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const ID = "11111111-1111-4111-8111-111111111111";
const journal: string[] = [];

const authMock = vi.fn();
const articleFindUniqueMock = vi.fn();
const translationFindManyMock = vi.fn();
const porteMock = vi.fn();
const purgeMock = vi.fn();
const transactionMock = vi.fn();

const tx = {
  article: {
    update: vi.fn(async () => ({ id: ID })),
    create: vi.fn(async () => ({ id: ID })),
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
    article: {
      findUnique: (a: unknown) => articleFindUniqueMock(a),
      update: () => Promise.resolve({ id: ID }),
    },
    articleTranslation: { findMany: (a: unknown) => translationFindManyMock(a) },
    activityLog: { create: () => Promise.resolve(undefined) },
    // Deux formes : tableau (archivage) et fonction (enregistrement).
    $transaction: async (arg: unknown) => {
      await transactionMock();
      const r =
        typeof arg === "function"
          ? await (arg as (t: typeof tx) => unknown)(tx)
          : await Promise.all(arg as Promise<unknown>[]);
      journal.push("ecriture");
      return r;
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
vi.mock("@/server/actions/content-gen/article-purge", () => ({
  purgerArticleRetire: (a: unknown, c: unknown) => purgeMock(a, c),
  rafraichirFaqDeLArticle: vi.fn(async () => undefined),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { archiveArticleAction, upsertArticleAction } from "@/features/admin-blog/actions";

function formArchive(): FormData {
  const fd = new FormData();
  fd.set("id", ID);
  return fd;
}

function formEnregistrement(status: string, slug: string): FormData {
  const fd = new FormData();
  fd.set("id", ID);
  fd.set("status", status);
  fd.set("fr_title", "Titre FR");
  fd.set("fr_slug", slug);
  fd.set("fr_body_html", "<p>Corps FR</p>");
  return fd;
}

function etatAvant(status: string, isNews = false): void {
  articleFindUniqueMock.mockResolvedValue({
    status,
    isNews,
    translations: [{ locale: "fr", slug: "ancien-slug", body: "<p>Ancien</p>" }],
  });
}

const slugsPurges = () => purgeMock.mock.calls.map((c) => (c[0] as { slug: string }).slug);

beforeEach(() => {
  vi.clearAllMocks();
  journal.length = 0;
  authMock.mockResolvedValue({ user: { id: "u1", role: "admin" } });
  porteMock.mockResolvedValue({ action: "autoriser" });
  transactionMock.mockResolvedValue(undefined);
  articleFindUniqueMock.mockResolvedValue(null);
  purgeMock.mockImplementation(async () => {
    journal.push("purge");
  });
  translationFindManyMock.mockResolvedValue([
    { locale: "en", slug: "old-slug-en", article: { isNews: true } },
    { locale: "fr", slug: "ancien-slug", article: { isNews: true } },
  ]);
});

describe("archivage", () => {
  it("réussi : purge du slug français, après l'écriture", async () => {
    const r = await archiveArticleAction({ ok: true }, formArchive());
    expect(r).toEqual({ ok: true });
    expect(purgeMock.mock.calls).toEqual([
      [{ slug: "ancien-slug", isNews: true }, "admin-blog-archive"],
    ]);
    expect(journal).toEqual(["ecriture", "purge"]);
  });

  it("écriture en échec : aucune purge", async () => {
    transactionMock.mockRejectedValue(new Error("base indisponible"));
    await expect(archiveArticleAction({ ok: true }, formArchive())).rejects.toThrow(
      "base indisponible",
    );
    expect(purgeMock).not.toHaveBeenCalled();
  });

  it("purge qui lève : l'archivage rend quand même son succès", async () => {
    purgeMock.mockRejectedValue(new Error("CDN injoignable"));
    const r = await archiveArticleAction({ ok: true }, formArchive());
    expect(r).toEqual({ ok: true });
    expect(purgeMock).toHaveBeenCalledTimes(1);
  });
});

describe("enregistrement", () => {
  const enregistrer = (status: string, slug: string) =>
    upsertArticleAction({ ok: false, error: "" }, formEnregistrement(status, slug));

  it.each(["draft", "archived"])("publié → %s : 1 purge, après l'écriture", async (status) => {
    etatAvant("published");
    const r = await enregistrer(status, "ancien-slug");
    expect(r).toMatchObject({ ok: true });
    expect(purgeMock.mock.calls).toEqual([
      [{ slug: "ancien-slug", isNews: false }, "admin-blog-retrait"],
    ]);
    expect(journal).toEqual(["ecriture", "purge"]);
  });

  it("publié → brouillon avec slug changé : seule l'ancienne adresse", async () => {
    etatAvant("published");
    await enregistrer("draft", "nouveau-slug");
    expect(slugsPurges()).toEqual(["ancien-slug"]);
  });

  it("publié, slug changé : purge de l'ancienne ET de la nouvelle adresse", async () => {
    etatAvant("published", true);
    const r = await enregistrer("published", "nouveau-slug");
    expect(r).toMatchObject({ ok: true });
    expect(purgeMock.mock.calls).toEqual([
      [{ slug: "ancien-slug", isNews: true }, "admin-blog-adresse"],
      [{ slug: "nouveau-slug", isNews: true }, "admin-blog-adresse"],
    ]);
  });

  it.each([
    ["published", "published", "ancien-slug"],
    ["draft", "draft", "ancien-slug"],
    ["draft", "draft", "nouveau-slug"],
    ["draft", "published", "ancien-slug"],
    ["draft", "published", "nouveau-slug"],
    ["archived", "draft", "ancien-slug"],
  ])("%s → %s (%s) : aucune purge", async (avant, apres, slug) => {
    etatAvant(avant);
    const r = await enregistrer(apres, slug);
    expect(r).toMatchObject({ ok: true });
    expect(purgeMock).not.toHaveBeenCalled();
  });

  it("écriture en échec : aucune purge", async () => {
    etatAvant("published");
    transactionMock.mockRejectedValue(new Error("base indisponible"));
    const r = await enregistrer("draft", "ancien-slug");
    expect(r).toEqual({ ok: false, error: "Erreur interne." });
    expect(purgeMock).not.toHaveBeenCalled();
  });

  it("purge qui lève : l'enregistrement rend quand même son succès", async () => {
    etatAvant("published");
    purgeMock.mockRejectedValue(new Error("CDN injoignable"));
    const r = await enregistrer("draft", "ancien-slug");
    expect(r).toMatchObject({ ok: true });
    expect(purgeMock).toHaveBeenCalledTimes(1);
  });
});

describe("création", () => {
  it.each(["draft", "published"])(
    "article créé en %s, aucun état avant : aucune purge",
    async (s) => {
      const fd = formEnregistrement(s, "nouveau-slug");
      fd.delete("id");
      const r = await upsertArticleAction({ ok: false, error: "" }, fd);
      expect(r).toMatchObject({ ok: true, created: true });
      expect(tx.article.create).toHaveBeenCalledTimes(1);
      expect(purgeMock).not.toHaveBeenCalled();
    },
  );
});

describe("accès en écriture refusé", () => {
  it.each([
    ["sans session", null],
    ["rôle en lecture", { user: { id: "u2", role: "viewer" } }],
  ])("%s : aucune écriture en base, aucune purge", async (_cas, session) => {
    authMock.mockResolvedValue(session);
    etatAvant("published");
    const refus = { ok: false, error: "Permission insuffisante." };
    expect(await archiveArticleAction({ ok: true }, formArchive())).toEqual(refus);
    expect(
      await upsertArticleAction(
        { ok: false, error: "" },
        formEnregistrement("draft", "ancien-slug"),
      ),
    ).toEqual(refus);
    expect(transactionMock).not.toHaveBeenCalled();
    for (const table of Object.values(tx)) {
      for (const ecriture of Object.values(table)) expect(ecriture).not.toHaveBeenCalled();
    }
    expect(journal).toEqual([]);
    expect(purgeMock).not.toHaveBeenCalled();
  });
});
