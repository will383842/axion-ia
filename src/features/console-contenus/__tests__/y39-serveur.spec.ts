/**
 * Y39 côté serveur : le champ refusé est désigné, l'anglais gardé est signalé, , les refus du blog sont en français.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const faux = vi.hoisted(() => ({
  existante: vi.fn(),
  ecrire: vi.fn(),
  prise: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u1", role: "admin" } }) }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => null }));
vi.mock("@/lib/indexnow", () => ({ pingIndexNow: vi.fn() }));
vi.mock("@/lib/prisma", () => {
  const traductions = { upsert: faux.ecrire, findUnique: faux.existante };
  const lecture = { findFirst: faux.prise };
  const tx = {
    helpArticle: { create: async () => ({ id: "a1" }), update: async () => ({ id: "a1" }) },
    helpArticleTranslation: traductions,
    caseStudy: { create: async () => ({ id: "c1" }), update: async () => ({ id: "c1" }) },
    caseStudyTranslation: traductions,
    article: { create: async () => ({ id: "b1" }) },
    articleTranslation: traductions,
    articleTagOnArticle: { deleteMany: vi.fn(), createMany: vi.fn() },
    activityLog: { create: async () => ({}) },
  };
  return {
    prisma: {
      $transaction: async (f: (t: typeof tx) => unknown) => f(tx),
      helpArticleTranslation: lecture,
      caseStudyTranslation: lecture,
      articleTranslation: lecture,
    },
  };
});

import { upsertArticleAction } from "@/features/admin-blog/actions";
import { upsertCaseStudyAction } from "@/features/admin-case-studies/actions";
import { upsertFAQAction } from "@/features/admin-faq/actions";
import { upsertHelpArticleAction } from "@/features/admin-help/actions";
import { upsertJobOfferAction } from "@/features/admin-job-offers/actions";

const init = { ok: false as const, error: "" };
const ID = "11111111-1111-4111-8111-111111111111";
const forme = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};
const AIDE = { fr_title: "Titre", fr_slug: "titre-court", fr_body_html: "<p>Un texte long.</p>" };
const CAS = {
  sector: "Industrie",
  companySizeRange: "10-49",
  fr_title: "Titre",
  fr_slug: "titre-court",
  fr_problem_html: "<p>Une situation de départ.</p>",
  fr_solution_html: "<p>Une solution mise en place.</p>",
};

beforeEach(() => {
  faux.existante.mockReset();
  faux.ecrire.mockReset();
  faux.prise.mockReset();
});

describe("champ désigné", () => {
  it("FAQ", async () => {
    expect(
      await upsertFAQAction(init, forme({ slug: "ok-ok", category: "general" })),
    ).toMatchObject({
      champ: "questionFr",
    });
  });

  it("aide : texte français, puis anglais incomplet", async () => {
    const fr = await upsertHelpArticleAction(init, forme({ ...AIDE, fr_body_html: "" }));
    expect(fr).toMatchObject({ champ: "fr_body_html" });
    const en = await upsertHelpArticleAction(init, forme({ ...AIDE, en_title: "Half" }));
    expect(en).toMatchObject({ champ: "en_slug", onglet: "en" });
  });

  it("cas concret : JSON et anglais incomplet", async () => {
    const json = await upsertCaseStudyAction(init, forme({ ...CAS, resultsQuantified: "{" }));
    expect(json).toMatchObject({ champ: "resultsJson" });
    for (const resultsQuantified of ["{}", '[{"value":3}]']) {
      const forme2 = await upsertCaseStudyAction(init, forme({ ...CAS, resultsQuantified }));
      expect(forme2).toMatchObject({
        champ: "resultsJson",
        error: expect.stringContaining("il faut une liste"),
      });
    }
    const en = await upsertCaseStudyAction(
      init,
      forme({ ...CAS, en_title: "T", en_slug: "tee", en_problem_html: "<p>Problem text.</p>" }),
    );
    expect(en).toMatchObject({ champ: "en_solution_html", onglet: "en" });
  });

  it("offre d'emploi", async () => {
    const r = await upsertJobOfferAction(init, forme({ slug: "Été" }));
    expect(r).toMatchObject({ champ: "slug" });
  });
});

describe.each([
  ["aide", upsertHelpArticleAction, AIDE],
  ["cas concret", upsertCaseStudyAction, CAS],
])("%s : anglais vidé", (_nom, action, saisie) => {
  it("signale la version anglaise gardée", async () => {
    faux.existante.mockResolvedValue({ locale: "en" });
    expect(await action(init, forme({ ...saisie, id: ID }))).toMatchObject({
      ok: true,
      anglaisGarde: true,
    });
  });

  it("ne dit rien sans version anglaise, ni à la création", async () => {
    faux.existante.mockResolvedValue(null);
    expect(await action(init, forme({ ...saisie, id: ID }))).not.toHaveProperty("anglaisGarde");
    faux.existante.mockResolvedValue({ locale: "en" });
    expect(await action(init, forme(saisie))).not.toHaveProperty("anglaisGarde");
  });
});

describe("blog : refus en français", () => {
  const fr = { fr_title: "Titre", fr_slug: "titre-court", fr_body_html: "<p>Un texte long.</p>" };

  it.each([
    [{ fr_title: "ab" }, "Contenu FR · Titre : au moins 3 caractères.", "fr_title", "fr"],
    [
      { en_title: "ab", en_slug: "slug-en", en_body_html: "<p>A long text.</p>" },
      "Contenu EN · Titre : au moins 3 caractères.",
      "en_title",
      "en",
    ],
  ])("%o", async (saisie, error, champ, onglet) => {
    const r = await upsertArticleAction(init, forme({ ...fr, ...saisie }));
    expect(r).toEqual({ ok: false, error, champ, onglet });
  });
});

const BLOG = { fr_title: "Titre", fr_slug: "titre-court", fr_body_html: "<p>Un texte long.</p>" };
const EN_BLOG = { en_title: "Title", en_slug: "short-title", en_body_html: "<p>A long text.</p>" };
const EN_CAS = {
  en_title: "Title",
  en_slug: "short-title",
  en_problem_html: "<p>A starting point.</p>",
  en_solution_html: "<p>A solution in place.</p>",
};

describe.each([
  ["aide", upsertHelpArticleAction, { ...AIDE, ...EN_BLOG }],
  ["cas concret", upsertCaseStudyAction, { ...CAS, ...EN_CAS }],
  ["blog", upsertArticleAction, { ...BLOG, ...EN_BLOG }],
])("%s : adresse courte déjà prise", (_nom, action, saisie) => {
  it.each(["fr", "en"] as const)("désigne le champ de la langue %s", async (langue) => {
    faux.ecrire.mockRejectedValue(new Error("Unique constraint failed on the fields"));
    faux.prise.mockImplementation(async ({ where }: { where: { locale: string } }) =>
      where.locale === langue ? { locale: langue } : null,
    );
    expect(await action(init, forme(saisie))).toEqual({
      ok: false,
      error: "Slug déjà utilisé pour cette langue.",
      champ: `${langue}_slug`,
      onglet: langue,
    });
  });

  it("ne désigne aucun champ si l'adresse n'est prise nulle part", async () => {
    faux.ecrire.mockRejectedValue(new Error("Unique constraint failed on the fields"));
    faux.prise.mockResolvedValue(null);
    expect(await action(init, forme(saisie))).toEqual({
      ok: false,
      error: "Slug déjà utilisé pour cette langue.",
    });
  });
});
