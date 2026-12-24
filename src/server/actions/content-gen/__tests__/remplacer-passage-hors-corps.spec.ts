// SLOG-8 — remplacer un passage hors du corps d'un article publié.

import { describe, it, expect, vi, beforeEach } from "vitest";

const h = vi.hoisted(() => ({
  role: { value: "admin" },
  article: { value: null as null | Record<string, unknown> },
  faqs: { value: [] as Array<Record<string, unknown>> },
  compte: { value: 1 },
  lectures: [] as unknown[],
  ecritures: [] as Array<{ quoi: string; where: unknown; data: Record<string, unknown> }>,
  purges: [] as string[][],
  journal: [] as Array<Record<string, unknown>>,
  journalEnPanne: { value: false },
  session: { value: true },
  indexation: vi.fn(async (..._a: unknown[]) => undefined),
}));

vi.mock("@/auth", () => ({
  auth: async () =>
    h.session.value ? { user: { id: "u1", email: "a@example.com", role: h.role.value } } : null,
}));
vi.mock("@/lib/prisma", () => {
  const client = {
    article: {
      findUnique: async () => (h.article.value ? { ...h.article.value } : null),
      // Comme la vraie base : la garde `updatedAt` compare la date, l'écriture la change.
      updateMany: async (a: { where: { updatedAt: Date }; data: Record<string, unknown> }) => {
        const art = h.article.value!;
        if (h.compte.value === 0 || +(art.updatedAt as Date) !== +a.where.updatedAt) {
          return { count: 0 };
        }
        h.ecritures.push({ quoi: "article", ...a });
        Object.assign(art, a.data);
        return { count: 1 };
      },
    },
    fAQ: {
      // Comme la vraie base : sans le bon `parentArticleId`, aucune fiche n'est rendue.
      findMany: async (a: { where?: { parentArticleId?: string } }) => {
        h.lectures.push(a.where);
        return h.faqs.value.filter(
          (f) => (f.parentArticleId ?? "art-1") === a.where?.parentArticleId,
        );
      },
      update: async (a: { where: unknown; data: Record<string, unknown> }) => {
        h.ecritures.push({ quoi: "faq", ...a });
        return null;
      },
    },
    articleTranslation: {
      update: async (a: { where: unknown; data: Record<string, unknown> }) => {
        h.ecritures.push({ quoi: "traduction", ...a });
        return null;
      },
    },
    activityLog: {
      create: async (a: { data: Record<string, unknown> }) => {
        if (h.journalEnPanne.value) throw new Error("journal en panne");
        h.journal.push(a.data);
      },
    },
  };
  // Une transaction qui échoue annule ses écritures.
  const $transaction = async (f: (tx: unknown) => unknown) => {
    const avant = h.ecritures.length;
    try {
      return await f(client);
    } catch (e) {
      h.ecritures.length = avant;
      throw e;
    }
  };
  return { prisma: { ...client, $transaction } };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("bullmq", () => ({ Queue: vi.fn() }));
vi.mock("@/server/content-gen/shared/activity-log", () => ({ logActivity: vi.fn() }));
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

const fille = (s: Record<string, unknown> = {}) => ({
  id: "f1",
  slug: "quel-delai",
  questionFr: "Quel délai ?",
  questionEn: "How long?",
  answerFr: "<p>Autre.</p>",
  answerEn: "<p>Other.</p>",
  ...s,
});

const geste = (s: Partial<Record<"champ" | "avant" | "apres" | "majVue", string>> = {}) =>
  remplacerPassageHorsCorps({
    articleId: "art-1",
    champ: "faqJson",
    avant: "deux jours ouvrés",
    apres: "trois jours ouvrés",
    majVue: MAJ.toISOString(),
    ...s,
  } as Parameters<typeof remplacerPassageHorsCorps>[0]);

beforeEach(() => {
  h.role.value = "admin";
  h.article.value = article();
  h.faqs.value = [];
  h.compte.value = 1;
  h.ecritures.length = 0;
  h.lectures.length = 0;
  h.purges.length = 0;
  h.journal.length = 0;
  h.journalEnPanne.value = false;
  h.session.value = true;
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
        questionFr: "Quel délai ?",
        questionEn: "How long?",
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
    h.faqs.value = [fille({ answerFr: "deux jours ouvrés" })];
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

  it("double envoi quand le nouveau contient l'ancien : le second est refusé sans écriture", async () => {
    const envoi = () => geste({ apres: "deux jours ouvrés pleins" });
    expect(await envoi()).toMatchObject({ ok: true });
    h.ecritures.length = 0;
    h.journal.length = 0;
    expect(await envoi()).toMatchObject({
      ok: false,
      message: expect.stringContaining("Déjà remplacé"),
    });
    expect(h.ecritures).toEqual([]);
    expect(h.journal).toEqual([]);
  });

  it("formulaire périmé (updatedAt affiché dépassé) : refus sans écriture", async () => {
    const r = await geste({ majVue: "2026-11-30T10:00:00.000Z" });
    expect(r).toMatchObject({ ok: false, message: expect.stringContaining("changé") });
    expect(h.ecritures).toEqual([]);
  });

  it("passage identique : refus", async () => {
    expect(await geste({ apres: "deux jours ouvrés" })).toMatchObject({
      ok: false,
      message: expect.stringContaining("identique"),
    });
    expect(h.ecritures).toEqual([]);
  });

  it("champ keyTakeaway : aucune FAQ fille touchée", async () => {
    h.faqs.value = [fille({ answerFr: "La relecture prend deux jours." })];
    const r = await geste({ champ: "keyTakeaway", avant: "deux jours", apres: "trois jours" });
    expect(r).toEqual({ ok: true, message: "Passage remplacé." });
    expect(h.ecritures.filter((e) => e.quoi === "faq")).toEqual([]);
  });

  it("question corrigée dans la fille, slug inchangé", async () => {
    h.faqs.value = [fille()];
    const r = await geste({ avant: "Quel délai", apres: "Quel est le délai" });
    expect(h.ecritures.find((e) => e.quoi === "faq")!.data).toEqual({
      questionFr: "Quel est le délai ?",
    });
    expect(r).toMatchObject({ ok: true, message: expect.stringContaining("modifiées : 1.") });
  });

  it("fille non corrigée (passage en double) : signalée", async () => {
    h.faqs.value = [fille({ answerFr: "deux jours ouvrés, puis deux jours ouvrés" })];
    const r = await geste();
    expect(h.ecritures.filter((e) => e.quoi === "faq")).toEqual([]);
    expect(r).toMatchObject({
      ok: true,
      message: expect.stringContaining("encore l'ancien passage : 1."),
    });
  });

  it("question de plus de 500 caractères : non écrite, signalée", async () => {
    h.faqs.value = [fille({ questionFr: `Quel délai ${"x".repeat(480)}` })];
    const r = await geste({ avant: "Quel délai", apres: "Quel est le délai habituel" });
    expect(h.ecritures.filter((e) => e.quoi === "faq")).toEqual([]);
    expect(r).toMatchObject({
      ok: true,
      message: expect.stringContaining("encore l'ancien passage : 1."),
    });
  });

  it("journal en panne : rien n'est écrit", async () => {
    h.journalEnPanne.value = true;
    await expect(geste()).rejects.toThrow("journal en panne");
    expect(h.ecritures).toEqual([]);
    expect(h.purges).toEqual([]);
  });

  it("faute déjà présente dans le champ : la correction passe", async () => {
    h.article.value = article({ keyTakeaway: "Certifié Qualiopi, en deux jours." });
    const r = await geste({ champ: "keyTakeaway", avant: "deux jours", apres: "trois jours" });
    expect(r).toMatchObject({ ok: true });
  });

  it("faute formée avec le texte autour du passage : refus", async () => {
    h.article.value = article({ keyTakeaway: "Un gain garanxx pour vous." });
    const r = await geste({ champ: "keyTakeaway", avant: "xx", apres: "ti" });
    expect(r).toMatchObject({ ok: false, message: expect.stringContaining("interdit") });
    expect(h.ecritures).toEqual([]);
  });

  it("article non publié : refus", async () => {
    h.article.value = article({ status: "draft" });
    expect(await geste()).toMatchObject({
      ok: false,
      message: expect.stringContaining("pas publié"),
    });
    expect(h.ecritures).toEqual([]);
  });

  it("deux occurrences : refus", async () => {
    h.article.value = article({ keyTakeaway: "deux jours, puis deux jours." });
    const r = await geste({ champ: "keyTakeaway", avant: "deux jours", apres: "trois jours" });
    expect(r).toMatchObject({ ok: false, message: expect.stringContaining("2 fois") });
    expect(h.ecritures).toEqual([]);
  });

  it("article absent : refus", async () => {
    h.article.value = null;
    expect(await geste()).toMatchObject({
      ok: false,
      message: expect.stringContaining("n'existe plus"),
    });
  });

  it("visiteur sans session : erreur, rien n'est écrit", async () => {
    h.session.value = false;
    await expect(geste()).rejects.toThrow("unauthorized");
    expect(h.ecritures).toEqual([]);
  });

  it("fiches filles limitées à l'article : parentArticleId dans findMany et update", async () => {
    h.faqs.value = [
      fille({ answerFr: "deux jours ouvrés" }),
      fille({ id: "f2", slug: "autre", parentArticleId: "art-2", answerFr: "deux jours ouvrés" }),
    ];
    expect(await geste()).toMatchObject({ ok: true });
    expect(h.lectures).toEqual([{ parentArticleId: "art-1" }]);
    const ecrites = h.ecritures.filter((e) => e.quoi === "faq");
    expect(ecrites.map((e) => e.where)).toEqual([{ id: "f1", parentArticleId: "art-1" }]);
  });

  it("fille stockée avec des entités (esperluette, espace insécable) : corrigée", async () => {
    h.article.value = article({
      faqJson: { faq: [{ question: "Qui ?", answer: "Achats & ventes\u00a0: deux jours." }] },
    });
    h.faqs.value = [fille({ answerFr: "<p>Achats &amp; ventes&nbsp;: deux jours.</p>" })];
    const r = await geste({
      avant: "Achats & ventes\u00a0: deux jours",
      apres: "Achats & ventes\u00a0: trois jours",
    });
    expect(h.ecritures.find((e) => e.quoi === "faq")!.data).toEqual({
      answerFr: "<p>Achats &amp; ventes&nbsp;: trois jours.</p>",
    });
    expect(r).toMatchObject({
      ok: true,
      message: expect.stringContaining("encore l'ancien passage : 0."),
    });
  });

  it("entités : un passage en double dans la fille reste compté", async () => {
    h.article.value = article({ faqJson: [{ question: "Qui ?", answer: "R&D ici." }] });
    h.faqs.value = [fille({ answerFr: "R&amp;D ici, R&amp;D là." })];
    const r = await geste({ avant: "R&D", apres: "Recherche" });
    expect(h.ecritures.filter((e) => e.quoi === "faq")).toEqual([]);
    expect(r).toMatchObject({
      ok: true,
      message: expect.stringContaining("encore l'ancien passage : 1."),
    });
  });

  it.each([
    ["directAnswer", "article"],
    ["excerpt", "traduction"],
  ])("champ %s : remplacé et journalisé", async (champ, table) => {
    const texte = "La relecture prend deux jours.";
    h.article.value = article({
      directAnswer: texte,
      translations: [{ id: "t1", slug: "mon-actu", excerpt: texte }],
    });
    const r = await geste({ champ, avant: "deux jours", apres: "trois jours" });
    expect(r).toEqual({ ok: true, message: "Passage remplacé." });
    const ecrit = h.ecritures.find((e) => e.quoi === table)!;
    expect(ecrit.data[champ]).toBe("La relecture prend trois jours.");
    expect(h.ecritures[0]!.where).toEqual({ id: "art-1", updatedAt: MAJ });
    expect(h.journal[0]!.changes).toMatchObject({ champ, ancienne: texte });
  });

  it.each(["directAnswer", "excerpt"])("champ %s : mêmes refus", async (champ) => {
    const texte = "deux jours, puis deux jours. Puis un mois.";
    h.article.value = article({
      directAnswer: texte,
      translations: [{ id: "t1", slug: "mon-actu", excerpt: texte }],
    });
    for (const [avant, apres] of [
      ["introuvable", "x"],
      ["deux jours", "trois jours"],
      ["un mois", "<b>un an</b>"],
      ["un mois", "certifié Qualiopi"],
    ] as const) {
      expect(await geste({ champ, avant, apres })).toMatchObject({ ok: false });
    }
    expect(h.ecritures).toEqual([]);
  });

  it.each([
    "L'IA prépare, une personne valide",
    "l’ia PREPARE une personne valide",
    "L'IA prépare et une personne valide",
  ])("variante de l'ancien slogan refusée : %s", async (apres) => {
    const r = await geste({ apres });
    expect(r).toMatchObject({ ok: false, message: expect.stringContaining("slogan") });
    expect(h.ecritures).toEqual([]);
  });
});
