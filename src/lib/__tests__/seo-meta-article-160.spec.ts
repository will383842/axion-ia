/** Méta-description d'article de blog : jusqu'à 160 caractères (colonne VARCHAR(160)) servis INTACTS ; autres pages inchangées. */
import { describe, expect, it } from "vitest";
import {
  buildProductMetadata,
  ensureArticleMetaDescription,
  META_DESCRIPTION_ARTICLE_MAX,
  META_DESCRIPTION_MAX,
} from "@/lib/seo";

const meta = (n: number) => `${"Une méta d'article ".repeat(12)}`.slice(0, n - 1).trimEnd() + ".";

describe("méta-description d'un article de blog", () => {
  it("159 caractères sortent intacts de buildProductMetadata (/blog/<slug>, article)", async () => {
    const d = meta(159).padEnd(159, "x");
    expect(d.length).toBe(159);
    const m = await buildProductMetadata({
      locale: "fr",
      path: "/blog/un-article",
      title: "Un article de blog sur l'IA en entreprise",
      description: d,
      ogType: "article",
    });
    expect(m.description).toBe(d);
    expect(m.description).not.toContain("…");
  });

  it("160 intacts, 161 recoupés", async () => {
    const base = {
      locale: "fr" as const,
      path: "/blog/un-article",
      title: "Un article de blog sur l'IA",
      ogType: "article" as const,
    };
    const d160 = meta(160).padEnd(160, "x");
    expect((await buildProductMetadata({ ...base, description: d160 })).description).toBe(d160);
    const d161 = `${d160}y`;
    expect((await buildProductMetadata({ ...base, description: d161 })).description).toContain("…");
  });

  it("ensureArticleMetaDescription garde une méta ≥ 80 intacte", () => {
    const d = meta(150).padEnd(150, "x");
    expect(ensureArticleMetaDescription(d, {})).toBe(d);
  });

  it("META_DESCRIPTION_ARTICLE_MAX vaut 160 (colonne VARCHAR(160))", () => {
    expect(META_DESCRIPTION_ARTICLE_MAX).toBe(160);
  });

  it("les autres pages restent plafonnées à META_DESCRIPTION_MAX", async () => {
    const d = meta(165).padEnd(165, "x");
    for (const cfg of [
      { path: "/audit" },
      { path: "/blog/un-article", ogType: "website" as const },
      { path: "/actualites/un-article", ogType: "article" as const },
    ]) {
      const m = await buildProductMetadata({
        locale: "fr",
        title: "Titre de page",
        description: d,
        ...cfg,
      });
      expect((m.description ?? "").length).toBeLessThanOrEqual(META_DESCRIPTION_MAX);
      expect(m.description).toContain("…");
    }
  });
});
