/**
 * AUD-L6c — rejeu du contrôle de doublon avec le VRAI contrôle des titres : seules la base et Redis
 * sont simulées.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  jobFindUnique: vi.fn(),
  jobFindMany: vi.fn(),
  articleFindMany: vi.fn(),
  publies: [] as Array<{ articleId: string; title: string; slug: string }>,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenJob: { findUnique: h.jobFindUnique, findMany: h.jobFindMany },
    articleTranslation: { findMany: h.articleFindMany },
    fAQ: { findMany: async () => [] },
  },
}));
vi.mock("@/lib/redis", () => ({ redis: {} }));

import { rejouerDoublonSujet } from "../rattrapage-doublon-io";

const TITRE = "Préparer le budget annuel d'une association";
const creeLe = new Date("2026-12-20T08:00:00Z");
const job = (inputPayload: unknown) => ({ createdAt: creeLe, inputPayload });

beforeEach(() => {
  vi.clearAllMocks();
  h.publies = [];
  h.jobFindUnique.mockResolvedValue(job({}));
  h.jobFindMany.mockResolvedValue([]);
  h.articleFindMany.mockImplementation(async (a: { where: { articleId?: { not: string } } }) =>
    h.publies.filter((p) => p.articleId !== a.where.articleId?.not),
  );
});

describe("rejouerDoublonSujet (contrôle réel des titres)", () => {
  it("mot-clé présent dans un slug publié mais titre différent : aucun doublon", async () => {
    h.publies = [{ articleId: "art-1", title: "Autre chose", slug: "charte-ia-en-entreprise" }];
    const entree = { jobId: "j1", titre: TITRE, sortie: { primaryKeyword: "charte ia" } };
    expect(await rejouerDoublonSujet(entree)).toBeNull();
  });

  it("rafraîchissement au même titre que son article : aucun doublon", async () => {
    h.publies = [{ articleId: "art-1", title: TITRE, slug: "budget" }];
    h.jobFindUnique.mockResolvedValue(job({ refreshArticleId: "art-1" }));
    expect(await rejouerDoublonSujet({ jobId: "j2", titre: TITRE })).toBeNull();
  });

  it("rafraîchissement au même titre qu'un AUTRE article : doublon", async () => {
    h.publies = [{ articleId: "art-9", title: TITRE, slug: "budget" }];
    h.jobFindUnique.mockResolvedValue(job({ refreshArticleId: "art-1" }));
    expect(await rejouerDoublonSujet({ jobId: "j2", titre: TITRE })).not.toBeNull();
  });

  it("sans refreshArticleId : doublon", async () => {
    h.publies = [{ articleId: "art-1", title: TITRE, slug: "budget" }];
    expect(await rejouerDoublonSujet({ jobId: "j1", titre: TITRE })).not.toBeNull();
  });

  it.each([
    ["vide", {}],
    ["titre fait d'espaces", { title: "   " }],
    ["seulement un mot-clé", { primaryKeyword: TITRE }],
  ])("job en file sans titre (%s) : non comparé", async (_nom, inputPayload) => {
    h.jobFindMany.mockResolvedValue([{ inputPayload }]);
    expect(await rejouerDoublonSujet({ jobId: "j1", titre: TITRE })).toBeNull();
  });

  it.each(["", "   ", "???"])(
    "titre « %s » : aucun doublon, aucune lecture, un avertissement",
    async (titre) => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      expect(await rejouerDoublonSujet({ jobId: "j1", titre })).toBeNull();
      expect(warn).toHaveBeenCalledTimes(1);
      expect(JSON.parse(warn.mock.calls[0]![0] as string)).toEqual({
        event: "porte_qualite.rejeu_titre_vide",
        jobId: "j1",
      });
      expect(h.jobFindUnique).not.toHaveBeenCalled();
      expect(h.jobFindMany).not.toHaveBeenCalled();
      expect(h.articleFindMany).not.toHaveBeenCalled();
      warn.mockRestore();
    },
  );

  it("deux rafraîchissements du même article au même titre : aucun doublon", async () => {
    h.jobFindUnique.mockResolvedValue(job({ refreshArticleId: "art-1" }));
    h.jobFindMany.mockResolvedValue([
      { inputPayload: { title: TITRE, refreshArticleId: "art-1" } },
    ]);
    expect(await rejouerDoublonSujet({ jobId: "j2", titre: TITRE })).toBeNull();
  });

  it.each([
    ["qui rafraîchit un AUTRE article", { title: TITRE, refreshArticleId: "art-9" }],
    ["qui n'est pas un rafraîchissement", { title: TITRE }],
  ])("rafraîchissement contre un job en file %s : doublon", async (_nom, inputPayload) => {
    h.jobFindUnique.mockResolvedValue(job({ refreshArticleId: "art-1" }));
    h.jobFindMany.mockResolvedValue([{ inputPayload }]);
    expect(await rejouerDoublonSujet({ jobId: "j2", titre: TITRE })).not.toBeNull();
    // Mêmes jobs comparés qu'ailleurs : en file, créés avant, jamais lui-même.
    expect(h.jobFindMany.mock.calls[0]![0].where).toMatchObject({
      id: { not: "j2" },
      createdAt: { lt: creeLe },
    });
  });
});
