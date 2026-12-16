// @vitest-environment node
/**
 * Une page indexable est dans son plan, une page hors plan est noindex — pour les articles de blog et guides.
 *
 * Mesuré le 07/12/2026 : 17 articles servaient `index, follow` sans figurer dans `sitemap-blog.xml`, parce que
 * le plan exigeait `qualityScore >= 70` et pas la page. Les deux lisent désormais `@/lib/seo/indexabilite-article`.
 * Ce test COMPARE la décision du plan à celle de la page sur une grille d'articles : il rougit si l'une dérive.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  articleDansLePlanBlog,
  BARRIERE_NOTE_DEPUIS,
  BARRIERE_RESSEMBLANCE_DEPUIS,
  BLOG_SITEMAP_MIN_QUALITY_SCORE,
  tierEffectifArticle,
  WHERE_ARTICLE_DANS_LE_PLAN_BLOG,
  type IndexationTierDb,
} from "@/lib/seo/indexabilite-article";

const TIERS: IndexationTierDb[] = [
  "tier_1_indexable",
  "tier_2_noindex_follow",
  "tier_3_noindex_nofollow",
];
const NOTES = [null, 0, 69, 69.9, 70, 71, 100];
const ANCIEN = new Date(BARRIERE_NOTE_DEPUIS.getTime() - 86_400_000);
const NOUVEAU = new Date(BARRIERE_NOTE_DEPUIS.getTime() + 86_400_000);
const ENTRE = NOUVEAU;
const TARD = new Date(BARRIERE_RESSEMBLANCE_DEPUIS.getTime() + 86_400_000);
const DATES = [null, ANCIEN, ENTRE, TARD];
const RESS = [null, 0.29, 0.3, 0.31];
const lire = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

function correspondAuWhere(row: {
  indexationTier: string;
  isNews: boolean;
  qualityScore: number | null;
  publishedAt: Date | null;
  plagiarismScore?: number | null;
}) {
  const w = WHERE_ARTICLE_DANS_LE_PLAN_BLOG;
  const cond = (c: Record<string, unknown>): boolean => {
    if ("qualityScore" in c)
      return (
        row.qualityScore !== null && row.qualityScore >= (c.qualityScore as { gte: number }).gte
      );
    if ("plagiarismScore" in c) {
      const p = c.plagiarismScore as null | { lte: number };
      const v = row.plagiarismScore ?? null;
      return p === null ? v === null : v !== null && v <= p.lte;
    }
    const pa = c.publishedAt as null | { lt: Date };
    if (pa === null) return row.publishedAt === null;
    return row.publishedAt !== null && row.publishedAt < pa.lt;
  };
  return (
    row.indexationTier === w.indexationTier &&
    row.isNews === w.isNews &&
    w.AND.every((g) => g.OR.some((c) => cond(c as Record<string, unknown>)))
  );
}

describe("page ↔ plan : la même décision sur toute la grille", () => {
  for (const tier of TIERS)
    for (const note of NOTES)
      for (const isNews of [false, true])
        for (const publishedAt of DATES)
          for (const plagiarismScore of RESS) {
            it(`${tier} · note ${note} · actualité ${isNews} · ress ${plagiarismScore} · publié ${publishedAt?.toISOString() ?? "?"}`, () => {
              const a = {
                indexationTier: tier,
                isNews,
                qualityScore: note,
                publishedAt,
                plagiarismScore,
              };
              const dansPlan = articleDansLePlanBlog(a);
              // Le plan (requête) et la fonction disent la même chose.
              expect(dansPlan).toBe(
                correspondAuWhere({
                  indexationTier: tier,
                  isNews,
                  qualityScore: note,
                  publishedAt,
                  plagiarismScore,
                }),
              );
              if (!isNews) {
                // La page : indexable ⇔ dans le plan (hors plan = noindex).
                expect(tierEffectifArticle(a) === "tier_1_indexable").toBe(dansPlan);
              }
            });
          }

  it("ROUGIT si un article existant sort de l'index : jamais de noindex sur un article publié avant la barrière", () => {
    for (const note of NOTES)
      for (const publishedAt of [null, ANCIEN, new Date("2025-01-01")]) {
        const a = { indexationTier: "tier_1_indexable" as const, qualityScore: note, publishedAt };
        expect(tierEffectifArticle(a), `note ${note}`).toBe("tier_1_indexable");
        expect(articleDansLePlanBlog(a), `note ${note}`).toBe(true);
      }
  });

  it("un article publié APRÈS la barrière, sous le seuil ou jamais noté, est noindex,follow ; les autres tiers ne bougent pas", () => {
    const n = { publishedAt: NOUVEAU };
    expect(
      tierEffectifArticle({ indexationTier: "tier_1_indexable", qualityScore: 69, ...n }),
    ).toBe("tier_2_noindex_follow");
    expect(
      tierEffectifArticle({ indexationTier: "tier_1_indexable", qualityScore: null, ...n }),
    ).toBe("tier_2_noindex_follow");
    expect(
      tierEffectifArticle({ indexationTier: "tier_1_indexable", qualityScore: 70, ...n }),
    ).toBe("tier_1_indexable");
    expect(
      tierEffectifArticle({ indexationTier: "tier_3_noindex_nofollow", qualityScore: 95, ...n }),
    ).toBe("tier_3_noindex_nofollow");
  });

  it("le seuil du plan est le seuil de la règle (70) ; sitemap.ts branche le fragment, sans where en dur", () => {
    expect(BLOG_SITEMAP_MIN_QUALITY_SCORE).toBe(70);
    const s = lire("src/app/sitemap.ts");
    expect(s).toContain('from "@/lib/seo/indexabilite-article"');
    expect(s.match(/\.\.\.WHERE_ARTICLE_DANS_LE_PLAN_BLOG/g)).toHaveLength(2);
    expect(s).not.toMatch(/qualityScore: \{ gte: BLOG_SITEMAP_MIN_QUALITY_SCORE \}/);
  });
});

describe("les pages lisent la règle unique", () => {
  it("le chargeur de blog et celui des guides passent par tierEffectifArticle", () => {
    expect(lire("src/server/content-gen/blog/loader.ts")).toContain("tierEffectifArticle(");
    expect(lire("src/server/content-gen/guides/loader.ts")).toContain("tierEffectifArticle(");
  });
  it("le chargeur de blog lit la note et la date de publication (sinon la règle ne voit rien)", () => {
    expect(lire("src/server/content-gen/blog/loader.ts")).toMatch(
      /qualityScore: true,\s*publishedAt: true/,
    );
  });
});
