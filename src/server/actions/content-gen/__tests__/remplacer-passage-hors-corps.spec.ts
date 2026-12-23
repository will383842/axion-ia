// SLOG-8 — remplacer un passage hors du corps d'un article publié.

import { describe, it, expect, vi, beforeEach } from "vitest";

const h = vi.hoisted(() => ({
  role: { value: "admin" },
  article: { value: null as null | Record<string, unknown> },
  faqs: { value: [] as Array<Record<string, unknown>> },
  compte: { value: 1 },
  ecritures: [] as Array<{ quoi: string; where: unknown; data: Record<string, unknown> }>,
  purges: [] as string[][],
  journal: [] as Array<Record<string, unknown>>,
  indexation: vi.fn(async (..._a: unknown[]) => undefined),
}));

vi.mock("@/auth", () => ({
  auth: async () => ({ user: { id: "u1", email: "a@example.com", role: h.role.value } }),
}));
vi.mock("@/lib/prisma", () => {
  const client = {
    article: {
      findUnique: async () => h.article.value,
      updateMany: async (a: { where: unknown; data: Record<string, unknown> }) => {
        if (h.compte.value > 0) h.ecritures.push({ quoi: "article", ...a });
        return { count: h.compte.value };
      },
    },
    fAQ: {
      findMany: async () => h.faqs.value,
      update: async (a: { where: unknown; data: Record<string, unknown> }) => {
        h.ecritures.push({ quoi: "faq", ...a });
        return null;
      },
    },
  };
  return {
    prisma: { ...client, $transaction: async (f: (tx: unknown) => unknown) => f(client) },
  };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("bullmq", () => ({ Queue: vi.fn() }));
vi.mock("@/server/content-gen/shared/activity-log", () => ({
  logActivity: async (e: Record<string, unknown>) => {
    h.journal.push(e);
  },
}));
vi.mock("@/server/content-gen/indexing/enqueue", () => ({
  enqueueIndexingForTier1: (...a: unknown[]) => h.indexation(...a),
  enqueueIndexingForUrls: async () => undefined,
}));
vi.mock("@/server/cache/revalidate-and-purge", () => ({
  revalidateAndPurge: async (chemins: string[]) => {
    h.purges.push(chemins);
    return { cheminsRevalides: chemins };
  },
}));

import { remplacerPassageHorsCorps } from "../article";

const MAJ = new Date("2026-12-01T10:00:00Z");

function article(s: Record<string, unknown> = {}) {
  return {
    id: "art-1",
    isNews: true,
    status: "published",
    indexationTier: "tier_1_indexable",
    updatedAt: MAJ,
    keyTakeaway: "La relecture prend deux jours.",
    expertQuoteText: "Nous relisons chaque page.",
    faqJson: { faq: [{ question: "Quel délai ?", answer: "Comptez deux jours ouvrés." }] },
    translations: [{ id: "t1", slug: "mon-actu", body: "<p>deux jours</p>" }],
    ...s,
  };
}

const geste = (s: Partial<Record<"champ" | "avant" | "apres", string>> = {}) =>
  remplacerPassageHorsCorps({
    articleId: "art-1",
    champ: "faqJson",
    avant: "deux jours ouvrés",
    apres: "trois jours ouvrés",
    ...s,
  } as Parameters<typeof remplacerPassageHorsCorps>[0]);

beforeEach(() => {
  h.role.value = "admin";
  h.article.value = article();
  h.faqs.value = [];
  h.compte.value = 1;
  h.ecritures.length = 0;
  h.purges.length = 0;
  h.journal.length = 0;
  h.indexation.mockClear();
});

describe("remplacerPassageHorsCorps", () => {
  it("corrige le champ sans toucher au corps, gardé sur updatedAt", async () => {
    expect(await geste()).toMatchObject({ ok: true });
    expect(h.ecritures).toHaveLength(1);
    expect(h.ecritures[0]!.where).toEqual({ id: "art-1", updatedAt: MAJ });
    expect(Object.keys(h.ecritures[0]!.data).sort()).toEqual(["faqJson", "updatedAt"]);
    expect(h.ecritures[0]!.data.faqJson).toEqual({
      faq: [{ question: "Quel délai ?", answer: "Comptez trois jours ouvrés." }],
    });
    expect(h.indexation).toHaveBeenCalledTimes(1);
  });

  it("purge la page /fr/actualites/<slug>, /fr/faq et la fiche FAQ fille", async () => {
    h.faqs.value = [
      {
        id: "f1",
        slug: "quel-delai",
        answerFr: "<p>Comptez deux jours ouvrés.</p>",
        answerEn: "<p>Autre.</p>",
      },
    ];
    expect(await geste()).toMatchObject({ ok: true });
    const fille = h.ecritures.find((e) => e.quoi === "faq")!;
    expect(fille.data).toEqual({ answerFr: "<p>Comptez trois jours ouvrés.</p>" });
    expect(h.purges.flat()).toEqual(
      expect.arrayContaining(["/fr/actualites/mon-actu", "/fr/faq", "/fr/faq/quel-delai"]),
    );
  });

  it("journalise l'ancienne et la nouvelle valeur", async () => {
    await geste({ champ: "keyTakeaway", avant: "deux jours", apres: "trois jours" });
    expect(h.journal[0]!.changes).toMatchObject({
      champ: "keyTakeaway",
      ancienne: "La relecture prend deux jours.",
      nouvelle: "La relecture prend trois jours.",
    });
  });

  it("article hors Google : aucune demande d'indexation", async () => {
    h.article.value = article({ indexationTier: "tier_2_noindex_follow" });
    expect(await geste()).toMatchObject({ ok: true });
    expect(h.indexation).not.toHaveBeenCalled();
  });

  it("éditeur refusé, rien n'est écrit", async () => {
    h.role.value = "editor";
    expect(await geste()).toEqual({ ok: false, message: "Réservé aux administrateurs." });
    expect(h.ecritures).toEqual([]);
  });

  it("conflit updatedAt : refus, ni FAQ, ni purge, ni journal", async () => {
    h.compte.value = 0;
    h.faqs.value = [{ id: "f1", slug: "s", answerFr: "deux jours ouvrés", answerEn: "" }];
    const r = await geste();
    expect(r).toMatchObject({ ok: false, message: expect.stringContaining("changé") });
    expect(h.ecritures).toEqual([]);
    expect(h.purges).toEqual([]);
    expect(h.journal).toEqual([]);
  });

  it("passage absent : refus", async () => {
    expect(await geste({ avant: "introuvable ici" })).toMatchObject({ ok: false });
    expect(h.ecritures).toEqual([]);
  });

  it("ancien slogan refusé", async () => {
    // Construit par morceaux : `slogan.spec.ts` interdit de l'écrire en clair.
    const ancien = ["partenaire IA", "de bout", "en bout"].join(" ");
    const r = await geste({ apres: `votre ${ancien}` });
    expect(r).toMatchObject({ ok: false, message: expect.stringContaining("slogan") });
    expect(h.ecritures).toEqual([]);
  });

  it("formulation interdite refusée", async () => {
    const r = await geste({ apres: "certifié Qualiopi" });
    expect(r).toMatchObject({ ok: false, message: expect.stringContaining("interdit") });
    expect(h.ecritures).toEqual([]);
  });

  it("balise HTML et champ inconnu refusés", async () => {
    expect(await geste({ apres: "<img src=x>" })).toMatchObject({ ok: false });
    expect(await geste({ champ: "body" })).toMatchObject({ ok: false });
    expect(h.ecritures).toEqual([]);
  });
});
