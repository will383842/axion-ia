/** Santé, « Ce qui a été fait » : le titre et l'adresse de l'article, jamais son identifiant. */
import { describe, expect, it, vi } from "vitest";

import { lireChangementsRecents } from "../aujourdhui-lecture";

const A1 = "11111111-1111-4111-8111-111111111111";
const A2 = "22222222-2222-4222-8222-222222222222";
const LE = new Date("2026-12-24T10:00:00Z");
const MAINTENANT = new Date("2026-12-25T21:00:00Z");

const ligne = (id: string, cibleType: string, cibleId: string, url: string | null = null) => ({
  id,
  cibleType,
  cibleId,
  url,
  champ: "body",
  etat: "appliquee",
  appliqueeLe: LE,
});
const lire = async (lignes: unknown[], articles: (a: unknown) => Promise<unknown[]>) =>
  (
    await lireChangementsRecents(
      {
        seoModification: { findMany: async () => lignes },
        articleTranslation: { findMany: articles },
      },
      MAINTENANT,
    )
  )?.map((l) => [l.titre, l.page]);

describe("lireChangementsRecents", () => {
  it("titre et adresse, en une seule lecture ; une PR et une page gardent leur texte", async () => {
    const findMany = vi.fn(async () => [
      {
        articleId: A1,
        slug: "ia-pme",
        title: "L'IA en PME",
        article: { isNews: false, templateVariant: null, status: "published" },
      },
    ]);
    expect(
      await lire(
        [
          ligne("m1", "article", A1),
          ligne("m2", "article", A2),
          ligne("m3", "pr", "4999:blog"),
          ligne("m4", "ville", "x", "/fr/implantations/x"),
        ],
        findMany,
      ),
    ).toEqual([
      ["L'IA en PME", "/fr/blog/ia-pme"],
      ["Article introuvable", "supprimé, ou sans version française"],
      [null, "PR #4999"],
      [null, "/fr/implantations/x"],
    ]);
    expect(findMany).toHaveBeenCalledTimes(1);
  });

  it("articles illisibles : la liste reste, sans identifiant ni « introuvable »", async () => {
    const r = await lire([ligne("m1", "article", A1)], () => Promise.reject(new Error("panne")));
    expect(r).toHaveLength(1);
    expect(JSON.stringify(r)).not.toMatch(/introuvable|11111111/);
  });
});
