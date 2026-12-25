import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { refreshSansSujet } from "./refresh-sans-sujet";

describe("refreshSansSujet (défense du worker)", () => {
  it("refresh sans mot-clé → arrêt", () => {
    expect(refreshSansSujet("blog_article", { refreshArticleId: "a1" }, undefined)).toBe(true);
    expect(refreshSansSujet("blog_article", { refreshArticleId: "a1" }, "  ")).toBe(true);
  });
  it("refresh avec mot-clé → continue ; job normal sans mot-clé → continue (sélecteur)", () => {
    expect(refreshSansSujet("blog_article", { refreshArticleId: "a1" }, "audit ia")).toBe(false);
    expect(refreshSansSujet("blog_article", {}, undefined)).toBe(false);
  });
  it("blog_from_rss jamais touché", () => {
    expect(refreshSansSujet("blog_from_rss", { refreshArticleId: "a1" }, undefined)).toBe(false);
  });
  it("le worker teste la défense AVANT d'appeler selectKeywordRich, et sans throw", () => {
    const src = readFileSync(
      join(process.cwd(), "src/server/queue/workers/content-gen-worker.ts"),
      "utf8",
    );
    // Le test AVANT le sélecteur est dans `resoudreSujet` (prouvé par ses espions) ; le worker
    // branche la défense dessus et échoue net, sans throw.
    const defense = src.indexOf("refreshSansSujet(contentType, inputPayload, motCle)");
    const echec = src.indexOf("if (sujet.refreshSansSujet)");
    expect(defense).toBeGreaterThan(0);
    expect(echec).toBeGreaterThan(defense);
    const bloc = src.slice(echec, echec + 700);
    expect(bloc).toContain('status: "failed"');
    expect(bloc).toContain("return;");
    expect(bloc).not.toContain("throw ");
  });
});
