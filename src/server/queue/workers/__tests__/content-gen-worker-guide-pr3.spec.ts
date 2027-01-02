// @vitest-environment node
/**
 * Contenus récents du secteur (lecture seule) : éteint = aucune requête ; allumé = forme de la
 * requête, 20 au plus, job courant exclu ; erreur de base = liste vide sans échec.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { findJobs, findTrad } = vi.hoisted(() => ({ findJobs: vi.fn(), findTrad: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenJob: { findMany: findJobs },
    articleTranslation: { findMany: findTrad },
  },
}));
vi.mock("@/server/content-gen/shared/generation-log", () => ({
  logStep: vi.fn(async () => undefined),
  logStepError: vi.fn(async () => undefined),
}));

import {
  chargerContenusRecentsSecteur,
  entreesGuideConviction,
} from "@/server/content-gen/contenus-recents-secteur";

const sauve = process.env.CONTENU_GUIDE_CONVICTION_V1;
beforeEach(() => {
  findJobs.mockReset();
  findTrad.mockReset();
  findTrad.mockResolvedValue([]);
});
afterEach(() => {
  if (sauve === undefined) delete process.env.CONTENU_GUIDE_CONVICTION_V1;
  else process.env.CONTENU_GUIDE_CONVICTION_V1 = sauve;
});

describe("entreesGuideConviction", () => {
  it("éteint : aucune requête, entrée vide", async () => {
    delete process.env.CONTENU_GUIDE_CONVICTION_V1;
    const r = await entreesGuideConviction({
      jobId: "j1",
      contentType: "blog_from_title",
      size: "PME",
      secteurPayload: "comptabilite_finance",
    });
    expect(r).toEqual({ contenusRecentsSecteur: [] });
    expect(findJobs).not.toHaveBeenCalled();
    expect(findTrad).not.toHaveBeenCalled();
  });

  it("allumé : forme de la requête, take 20, job courant exclu", async () => {
    process.env.CONTENU_GUIDE_CONVICTION_V1 = "true";
    findJobs.mockResolvedValue([
      { inputPayload: { title: "Titre A" }, outputBlogPostId: null },
      { inputPayload: {}, outputBlogPostId: "art1" },
    ]);
    findTrad.mockResolvedValue([{ articleId: "art1", title: "Titre B" }]);
    const r = await entreesGuideConviction({
      jobId: "j1",
      contentType: "blog_from_title",
      size: "PME",
      secteurPayload: "comptabilite_finance",
    });
    expect(r.targetPublic).toBe("dirigeant-pme");
    expect(r.contenusRecentsSecteur.map((c) => c.titre)).toEqual(["Titre A", "Titre B"]);
    const arg = findJobs.mock.calls[0]![0];
    expect(arg.take).toBe(20);
    expect(arg.where.id).toEqual({ not: "j1" });
    expect(arg.orderBy).toEqual({ createdAt: "desc" });
    // Échoués et annulés exclus, sauf les anciens articles retirés : leur sujet reste compté.
    expect(arg.where.AND).toHaveLength(1);
    const [actifs, retires, ...autres] = arg.where.AND[0].OR;
    expect(actifs.status.notIn).toEqual(expect.arrayContaining(["failed", "cancelled"]));
    expect(retires).toEqual({
      status: { in: ["cancelled"] },
      reviewQueue: {
        is: { reviewNotes: { startsWith: "Ancien article jamais publié, retiré le " } },
      },
    });
    expect(autres).toEqual([]);
    expect(arg.where.OR[0]).toEqual({
      inputPayload: { path: ["targetSecteur"], equals: "comptabilite_finance" },
    });
    expect(arg.where.OR.length).toBeGreaterThan(1);
    expect(arg.select).toEqual({ inputPayload: true, outputBlogPostId: true });
  });

  it("allumé mais autre type de contenu : aucune requête, entrée sans les nouveaux champs", async () => {
    process.env.CONTENU_GUIDE_CONVICTION_V1 = "true";
    const r = await entreesGuideConviction({
      jobId: "j1",
      contentType: "blog_article",
      size: "PME",
      org: "mairie",
      secteurPayload: "comptabilite_finance",
    });
    expect(r).toEqual({ contenusRecentsSecteur: [] });
    expect(r.targetPublic).toBeUndefined();
    expect(r.secteur).toBeUndefined();
    expect(findJobs).not.toHaveBeenCalled();
    expect(findTrad).not.toHaveBeenCalled();
  });

  it("erreur de base : liste vide, aucune exception", async () => {
    process.env.CONTENU_GUIDE_CONVICTION_V1 = "true";
    findJobs.mockRejectedValue(new Error("base indisponible"));
    const r = await entreesGuideConviction({
      jobId: "j1",
      contentType: "blog_from_title",
      secteurPayload: "comptabilite_finance",
      org: "mairie",
    });
    expect(r.contenusRecentsSecteur).toEqual([]);
    expect(r.targetPublic).toBe("collectivite-services");
  });

  it("chargerContenusRecentsSecteur propage l'erreur (le repli est dans l'appelant)", async () => {
    findJobs.mockRejectedValue(new Error("x"));
    await expect(chargerContenusRecentsSecteur("s", "j")).rejects.toThrow("x");
  });
});
