// @vitest-environment node

/** O8-1 — le calcul tient sous 10 s sur 1 000 articles fictifs de 1 500 mots. */
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";

import { proposer, type ArticleACalculer } from "../proposer";

const article = (i: number): ArticleACalculer => ({
  articleId: `id-${i}`,
  chemin: `/fr/blog/fictif-${i}`,
  titre: `Article fictif numéro ${i} sur un sujet inventé ${i % 50}`,
  themeId: `theme-${i % 8}`,
  themeNom: `Thème ${i % 8}`,
  corps: Array.from({ length: 1_500 }, (_, m) => `mot${i}x${m}`).join(" "),
  clics: 0,
  renomme: false,
  qualityScore: 80,
  seoScore: null,
});

describe("volume", () => {
  it("500 concernés contre 500 cibles en moins de 10 s", () => {
    const tous = Array.from({ length: 1_000 }, (_, i) => article(i));
    const debut = performance.now();
    const r = proposer(
      tous.slice(0, 500).map((a) => ({ ...a, depuis: "2030-01-01" })),
      tous.slice(500),
    );
    expect(r).toHaveLength(500);
    expect(performance.now() - debut).toBeLessThan(10_000);
  }, 60_000);

  it("titres variés, sans doublon : sous 10 s aussi", () => {
    const hasard = (g: number) =>
      createHash("sha256")
        .update(String(g))
        .digest("hex")
        .replace(/[0-9]/g, (c) => "ghijklmnop"[Number(c)]!);
    const tous = Array.from({ length: 1_000 }, (_, i) => ({
      ...article(i),
      titre: [0, 1, 2, 3, 4, 5].map((m) => hasard(i * 6 + m).slice(0, 8)).join(" "),
    }));
    const debut = performance.now();
    proposer(
      tous.slice(0, 500).map((a) => ({ ...a, depuis: "2030-01-01" })),
      tous.slice(500),
    );
    expect(performance.now() - debut).toBeLessThan(10_000);
  }, 60_000);
});
