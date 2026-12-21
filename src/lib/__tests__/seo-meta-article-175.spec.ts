/** Méta-description d'article de blog : 159 à 175 caractères servis INTACTS ; autres pages inchangées. */
import { describe, expect, it } from "vitest";
import {
  buildProductMetadata,
  ensureArticleMetaDescription,
  META_DESCRIPTION_MAX,
} from "@/lib/seo";

const meta = (n: number) => `${"Une méta d'article ".repeat(12)}`.slice(0, n - 1).trimEnd() + ".";

describe("méta-description d'un article de blog", () => {
  it("165 caractères sortent intacts de buildProductMetadata (/blog/<slug>, article)", async () => {
    const d = meta(165).padEnd(165, "x");
    expect(d.length).toBe(165);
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

  it("175 intacts, 176 recoupés", async () => {
    const base = {
      locale: "fr" as const,
      path: "/blog/un-article",
      title: "Un article de blog sur l'IA",
      ogType: "article" as const,
    };
    const d175 = meta(175).padEnd(175, "x");
    expect((await buildProductMetadata({ ...base, description: d175 })).description).toBe(d175);
    const d176 = `${d175}y`;
    expect((await buildProductMetadata({ ...base, description: d176 })).description).toContain("…");
  });

  it("ensureArticleMetaDescription garde une méta ≥ 80 intacte", () => {
    const d = meta(170).padEnd(170, "x");
    expect(ensureArticleMetaDescription(d, {})).toBe(d);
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
