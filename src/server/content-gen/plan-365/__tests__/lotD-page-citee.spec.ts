import { beforeEach, describe, expect, it, vi } from "vitest";

const { createMock } = vi.hoisted(() => ({ createMock: vi.fn() }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenJob: { create: createMock, count: vi.fn(), findMany: vi.fn() },
    $executeRaw: vi.fn(),
    contentGenConfig: { upsert: vi.fn(), updateMany: vi.fn() },
    articleTranslation: { findMany: vi.fn() },
  },
}));

import { TERMES_GLOSSAIRE } from "@/content/glossaire-reference";
import { preControleSujet } from "../plan-365";
import { creerPortsPlan365 } from "../plan-365-io";
import { lirePageCitee } from "../../quality/garde-doublon-sujet";
import type { SujetPlan365 } from "../types";

const S: SujetPlan365 = {
  n: 1,
  jourCible: "2026-12-01",
  id: "E01",
  question: "Alpha beta gamma delta epsilon",
  motCle: "alpha beta",
  intention: "information",
  modele: "guide",
  cta: "diagnostic",
  cible: "PME",
  secteurSlug: null,
  activiteSlug: null,
  titreDate: false,
};
const opts = { financementPublicAutorise: false };

beforeEach(() => createMock.mockReset());

describe("preControleSujet : page citée", () => {
  it("contre un article publié : page article + slug", () => {
    const r = preControleSujet(S, [{ titre: S.question, slug: "mon-article" }], opts);
    expect(r).toMatchObject({
      code: "doublon_publie",
      page: { genre: "article", slug: "mon-article" },
    });
  });

  it("contre une FAQ avec slugReel : page faq, détail avec le slug", () => {
    const r = preControleSujet(S, [], {
      ...opts,
      autresPages: [{ titre: S.question, slug: "", slugReel: "ma-faq", genre: "faq" }],
    });
    expect(r).toMatchObject({ code: "doublon_publie", page: { genre: "faq", slug: "ma-faq" } });
    expect(r?.detail).toContain("ma-faq");
  });

  it("contre le glossaire : pas de page", () => {
    const g = { ...S, question: TERMES_GLOSSAIRE[0]!.term, motCle: "zz" };
    const r = preControleSujet(g, [], {
      ...opts,
      autresPages: [{ titre: TERMES_GLOSSAIRE[0]!.term, slug: "", genre: "glossaire" }],
    });
    expect(r?.code).toBe("doublon_publie");
    expect(r && "page" in r).toBe(false);
  });
});

describe("ecarter : repère de page dans le motif", () => {
  it("motif terminé par [page=faq:...], relisible", async () => {
    createMock.mockResolvedValue({ id: "x" });
    await creerPortsPlan365({ add: vi.fn() } as never).ecarter(S, {
      code: "doublon_publie",
      detail: "d",
      page: { genre: "faq", slug: "ma-faq" },
    });
    const msg = createMock.mock.calls[0]![0].data.errorMessage as string;
    expect(msg).toMatch(/ \[page=faq:ma-faq\]$/);
    expect(lirePageCitee(msg)).toEqual({ genre: "faq", slug: "ma-faq" });
  });
});
