// @vitest-environment node
/**
 * V5-4 — barrière anti-contenu-mince, second volet : la RESSEMBLANCE (Jaccard interne < 30 %).
 *
 * Le volet « note ≥ 70 » est en ligne depuis #3293. Ici : un article publié à partir de la date de la barrière
 * dont la ressemblance mesurée à la génération (`Article.plagiarismScore`) est ≥ 0,30 est `noindex,follow` et hors
 * plan ; un article publié AVANT n'est JAMAIS touché (décision ferme) ; une ressemblance non mesurée ne pénalise pas.
 * Le plan (requête) et la page (fonction) doivent dire la même chose.
 */
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  articleDansLePlanBlog,
  BARRIERE_NOTE_DEPUIS,
  BARRIERE_RESSEMBLANCE_DEPUIS,
  BARRIERE_RESSEMBLANCE_MAX,
  tierEffectifArticle,
  WHERE_ARTICLE_DANS_LE_PLAN_BLOG,
} from "@/lib/seo/indexabilite-article";

const ANCIEN = new Date(BARRIERE_NOTE_DEPUIS.getTime() - 86_400_000);
const ENTRE = new Date(BARRIERE_NOTE_DEPUIS.getTime() + 86_400_000);
const NOUVEAU = new Date(BARRIERE_RESSEMBLANCE_DEPUIS.getTime() + 86_400_000);
const base = { indexationTier: "tier_1_indexable" as const, isNews: false };

describe("V5-4 · ressemblance des nouveaux articles", () => {
  it("le seuil est 0,30", () => {
    expect(BARRIERE_RESSEMBLANCE_MAX).toBe(0.3);
  });

  it("nouvel article bien noté mais trop ressemblant : noindex,follow et hors plan", () => {
    const a = { ...base, qualityScore: 90, publishedAt: NOUVEAU, plagiarismScore: 0.31 };
    expect(articleDansLePlanBlog(a)).toBe(false);
    expect(tierEffectifArticle(a)).toBe("tier_2_noindex_follow");
  });

  it("nouvel article bien noté et peu ressemblant : indexable", () => {
    const a = { ...base, qualityScore: 90, publishedAt: NOUVEAU, plagiarismScore: 0.29 };
    expect(articleDansLePlanBlog(a)).toBe(true);
    expect(tierEffectifArticle(a)).toBe("tier_1_indexable");
  });

  it("ressemblance non mesurée (null, absente) ou illisible : jamais de noindex inventé", () => {
    for (const p of [null, undefined, Number.NaN]) {
      const a = { ...base, qualityScore: 90, publishedAt: NOUVEAU, plagiarismScore: p };
      expect(tierEffectifArticle(a)).toBe("tier_1_indexable");
    }
  });

  it("accepte une Decimal Prisma (objet à toString)", () => {
    const dec = { toString: () => "0.45" };
    const a = { ...base, qualityScore: 90, publishedAt: NOUVEAU, plagiarismScore: dec };
    expect(tierEffectifArticle(a)).toBe("tier_2_noindex_follow");
  });

  it("ROUGIT si un article déjà publié sort de l'index à cause de la ressemblance", () => {
    for (const publishedAt of [null, ANCIEN, new Date("2025-01-01")])
      for (const qualityScore of [null, 10, 95]) {
        const a = { ...base, qualityScore, publishedAt, plagiarismScore: 0.99 };
        expect(tierEffectifArticle(a)).toBe("tier_1_indexable");
        expect(articleDansLePlanBlog(a)).toBe(true);
      }
  });

  it("ROUGIT : publié entre les deux dates, note 90, ressemblance 0,99 ⇒ indexable et au plan", () => {
    expect(BARRIERE_RESSEMBLANCE_DEPUIS.getTime()).toBeGreaterThan(BARRIERE_NOTE_DEPUIS.getTime());
    const a = { ...base, qualityScore: 90, publishedAt: ENTRE, plagiarismScore: 0.99 };
    expect(articleDansLePlanBlog(a)).toBe(true);
    expect(tierEffectifArticle(a)).toBe("tier_1_indexable");
  });

  it("0,30 pile (arrondi Decimal(5,2) d'un 0,296) reste indexable", () => {
    const a = { ...base, qualityScore: 90, publishedAt: NOUVEAU, plagiarismScore: 0.3 };
    expect(tierEffectifArticle(a)).toBe("tier_1_indexable");
  });

  it("le plan (requête) porte la même règle que la page", () => {
    const w = WHERE_ARTICLE_DANS_LE_PLAN_BLOG as unknown as {
      AND: Array<{ OR: Array<Record<string, unknown>> }>;
    };
    const [note, ress] = w.AND.map((g) => g.OR);
    expect(note).toContainEqual({ qualityScore: { gte: 70 } });
    expect(ress).toContainEqual({ publishedAt: { lt: BARRIERE_RESSEMBLANCE_DEPUIS } });
    expect(ress).toContainEqual({ plagiarismScore: null });
    expect(ress).toContainEqual({ plagiarismScore: { lte: BARRIERE_RESSEMBLANCE_MAX } });
  });
});

describe("V5-4 : jamais de noindex sur un article déjà publié", () => {
  it("la barrière est postérieure à la reprise du 16/12/2026 (jamais déjà dépassée à la mise en ligne)", () => {
    expect(BARRIERE_RESSEMBLANCE_DEPUIS.getTime()).toBeGreaterThanOrEqual(
      Date.parse("2026-12-17T00:00:00.000Z"),
    );
  });
  it("le rafraîchissement ne recopie plagiarismScore que sous la barrière : un article noindex en sort, un indexé n'y tombe pas", () => {
    const src = readFileSync("src/server/queue/workers/content-publish-worker.ts", "utf8");
    const debut = src.indexOf("await tx.article.update({");
    const fin = src.indexOf(": await tx.article.create({");
    expect(debut).toBeGreaterThan(0);
    expect(fin).toBeGreaterThan(debut);
    const maj = src.slice(debut, fin);
    expect(maj).toMatch(/Number\(cgJob\.plagiarismScore\)\s*<=\s*BARRIERE_RESSEMBLANCE_MAX/);
    expect(maj).toMatch(/\{\s*plagiarismScore:\s*cgJob\.plagiarismScore\s*\}/);
    // la création, elle, l'écrit une fois
    expect(src.slice(fin, fin + 6000)).toMatch(/plagiarismScore/);
  });
  it("IndexNow : un article noindex pour ressemblance n'est pas annoncé", () => {
    const src = readFileSync("src/server/queue/workers/content-publish-worker.ts", "utf8");
    const i = src.indexOf("tierEffectifArticle({");
    expect(i).toBeGreaterThan(0);
    const bloc = src.slice(i, src.indexOf("enqueueIndexingForTier1({", i));
    expect(bloc).toMatch(/plagiarismScore:\s*article\.plagiarismScore/);
    expect(bloc).toMatch(/tierServi === "tier_1_indexable"/);
    expect(src).not.toMatch(/if \(indexationTier === "tier_1_indexable"\) \{\s*try \{/);
  });
  it("le rafraîchissement ne recopie pas une note sous le seuil sur une note stockée au-dessus", () => {
    const src = readFileSync("src/server/queue/workers/content-publish-worker.ts", "utf8");
    const maj = src.slice(
      src.indexOf("await tx.article.update({"),
      src.indexOf(": await tx.article.create({"),
    );
    expect(maj).toMatch(/refreshNoteStockee\s*>=\s*BLOG_SITEMAP_MIN_QUALITY_SCORE/);
    expect(maj).toMatch(/cgJob\.qualityScore\s*<\s*BLOG_SITEMAP_MIN_QUALITY_SCORE/);
    expect(src).toMatch(
      /article\.findUnique\(\{\s*where: \{ id: refreshArticleId \},\s*select: \{ qualityScore: true \}/,
    );
  });
  it("les effets post-publication reçoivent le tier STOCKÉ de l'article, pas le tier calculé à la naissance", () => {
    const src = readFileSync("src/server/queue/workers/content-publish-worker.ts", "utf8");
    expect(src).toMatch(/effetsPostPublication\(article, article\.indexationTier, slugCandidate\)/);
    expect(src).not.toMatch(/effetsPostPublication\(article, indexationTier, slugCandidate\)/);
  });
});
