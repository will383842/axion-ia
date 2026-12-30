/**
 * G3 et M2 côté serveur : anglais facultatif (aide, cas concrets), messages en français avec le
 * nom du champ tel qu'il est affiché, contrôle d'adresse courte lisible par les navigateurs.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const faux = vi.hoisted(() => ({ traduction: vi.fn() }));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u1", role: "admin" } }) }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => null }));
vi.mock("@/lib/indexnow", () => ({ pingIndexNow: vi.fn() }));
vi.mock("@/lib/prisma", () => {
  const tx = {
    helpArticle: { create: async () => ({ id: "a1" }) },
    helpArticleTranslation: { upsert: faux.traduction },
    caseStudy: { create: async () => ({ id: "c1" }) },
    caseStudyTranslation: { upsert: faux.traduction },
    activityLog: { create: async () => ({}) },
  };
  return { prisma: { $transaction: async (f: (t: typeof tx) => unknown) => f(tx) } };
});

import { upsertCaseStudyAction } from "@/features/admin-case-studies/actions";
import { upsertCategoryAction } from "@/features/admin-categories/actions";
import { upsertFAQAction } from "@/features/admin-faq/actions";
import { upsertHelpArticleAction } from "@/features/admin-help/actions";

const init = { ok: false as const, error: "" };
const forme = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};
const VIDE_EN = (cles: string[]) => Object.fromEntries(cles.map((c) => [`en_${c}`, ""]));
const AIDE = {
  fr_title: "Titre",
  fr_slug: "titre-court",
  fr_body_html: "<p>Un texte assez long.</p>",
  ...VIDE_EN(["title", "slug", "body_json", "body_text", "excerpt"]),
  en_body_html: "<p></p>",
};
const CAS = {
  sector: "Industrie",
  companySizeRange: "10-49",
  fr_title: "Titre",
  fr_slug: "titre-court",
  fr_problem_html: "<p>Une situation de départ.</p>",
  fr_solution_html: "<p>Une solution mise en place.</p>",
  ...VIDE_EN(["title", "slug"]),
  en_problem_html: "",
  en_solution_html: "<p></p>",
};

beforeEach(() => faux.traduction.mockReset());

describe.each([
  ["aide", upsertHelpArticleAction, AIDE, "body"],
  ["cas concret", upsertCaseStudyAction, CAS, "problem"],
])("G3 : %s", (_nom, action, saisie, texte) => {
  it("sans anglais : enregistré, rien d'écrit en anglais", async () => {
    expect((await action(init, forme(saisie))).ok).toBe(true);
    expect(faux.traduction.mock.calls.map((c) => c[0].create.locale)).toEqual(["fr"]);
  });

  it("anglais incomplet : refus en français, onglet anglais désigné", async () => {
    const r = await action(init, forme({ ...saisie, en_title: "Half" }));
    expect(r).toMatchObject({ ok: false, onglet: "en" });
    expect(r.ok ? "" : r.error).toMatch(/version anglaise est incomplète/);
    expect(faux.traduction).not.toHaveBeenCalled();
  });

  it("refus sur le texte français : champ nommé, onglet français", async () => {
    const r = await action(init, forme({ ...saisie, [`fr_${texte}_html`]: "<p></p>" }));
    expect(r).toMatchObject({ ok: false, onglet: "fr" });
    expect(r.ok ? "" : r.error).toMatch(/^Contenu FR · (Corps|Problème)[^:]* : au moins/);
  });
});

describe("M2 : messages en français", () => {
  const faq = {
    slug: "adresse-courte",
    category: "general",
    questionFr: "Une question ?",
    questionEn: "A question?",
    answerFr: "Une réponse assez longue.",
    answerEn: "A long enough answer.",
  };

  it("FAQ : question trop courte", async () => {
    const r = await upsertFAQAction(init, forme({ ...faq, questionFr: "ab" }));
    expect(r).toEqual({
      ok: false,
      error: "Question (FR) : au moins 5 caractères.",
      champ: "questionFr",
    });
  });

  it("FAQ : adresse courte mal écrite", async () => {
    const r = await upsertFAQAction(init, forme({ ...faq, slug: "Été chaud" }));
    expect(r.ok ? "" : r.error).toMatch(/^Slug \(URL\) : seules les lettres minuscules/);
  });

  it("catégorie : couleur mal écrite", async () => {
    const r = await upsertCategoryAction(
      init,
      forme({ slug: "ok", nameFr: "Nom", nameEn: "Name", colorAccent: "rouge" }),
    );
    expect(r.ok ? "" : r.error).toMatch(/^Couleur accent : un dièse/);
  });
});

describe("M2 : contrôle de l'adresse courte dans le navigateur", () => {
  const RACINE = join(process.cwd(), "src/app/[locale]/(admin)/[adminPrefix]");
  it.each([
    "blog/BlogForm.tsx",
    "categories/CategoryForm.tsx",
    "help/HelpForm.tsx",
    "faq/FAQForm.tsx",
    "offres-emploi/JobOfferForm.tsx",
    "case-studies/CaseStudyForm.tsx",
  ])("%s", (fichier) => {
    const source = readFileSync(join(RACINE, fichier), "utf8");
    const motif = /pattern="(\[a-z0-9[^"]*)"/.exec(source)![1]!;
    // Les navigateurs compilent `pattern` avec le drapeau « v ».
    const regle = new RegExp(`^(?:${motif})$`, "v");
    expect(regle.test("adresse-courte-2")).toBe(true);
    expect(regle.test("Adresse courte")).toBe(false);
  });
});
