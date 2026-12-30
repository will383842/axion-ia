import { describe, it, expect } from "vitest";
import { dessinDe, dessinsSansVoisins } from "../dessins-voisins";

const liste = (n: number, categorySlug: string | null) =>
  Array.from({ length: n }, (_, i) => ({ slug: `article-${i}`, categorySlug }));

describe("dessins des articles sans photo", () => {
  it.each([null, "blog-implementations-ia", "blog-formations-ia", "blog-audits-ia"])(
    "%s : jamais le même dessin côte à côte ni l'un sous l'autre",
    (cat) => {
      const r = dessinsSansVoisins(liste(20, cat));
      r.forEach((d, i) => {
        expect(d).toBeTruthy();
        if (i >= 1) expect(d).not.toBe(r[i - 1]);
        if (i >= 3) expect(d).not.toBe(r[i - 3]);
      });
    },
  );

  it("choix stable d'après l'adresse, et varié", () => {
    expect(dessinDe("un-article", null)).toBe(dessinDe("un-article", null));
    expect(new Set(liste(30, null).map((a) => dessinDe(a.slug, null))).size).toBeGreaterThan(1);
  });

  it("dessin cohérent avec la rubrique ; choix éditorial conservé", () => {
    for (const a of liste(30, "blog-formations-ia")) {
      expect(["formation", "coaching", "tpe"]).toContain(dessinDe(a.slug, a.categorySlug));
    }
    expect(dessinDe("repondre-appel-offres-avec-ia", null, "appel_offres")).toBe("appel_offres");
  });

  it("un article avec photo ne compte pas", () => {
    const r = dessinsSansVoisins([{ slug: "a", categorySlug: null, photo: {} }]);
    expect(r).toEqual([null]);
  });
});
