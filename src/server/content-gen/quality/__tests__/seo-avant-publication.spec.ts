import { describe, expect, it } from "vitest";

import { controlerSeoAvantPublication, titreContientMotCle } from "../seo-avant-publication";

const H2 = "<h2>A</h2><p>x</p><h2>B</h2><p>x</p><h2>C</h2><p>x</p><h2>Sources</h2>";
const base = {
  contentType: "blog_from_keywords",
  metaTitle: "Formation IA à Lyon : le guide pour les dirigeants",
  metaDescription: "d".repeat(140),
  bodyHtml: H2,
  motCle: "formation IA Lyon",
};
const codes = (o: Partial<typeof base>) =>
  controlerSeoAvantPublication({ ...base, ...o }).map((e) => e.code);

describe("controlerSeoAvantPublication (audit § 6)", () => {
  it("entrée conforme : aucun écart", () => expect(codes({})).toEqual([]));
  it("metaTitle vide, trop long ou avec la marque", () => {
    expect(codes({ metaTitle: "" })).toContain("meta-titre-longueur");
    expect(codes({ metaTitle: "x".repeat(61) })).toContain("meta-titre-longueur");
    expect(codes({ metaTitle: "Formation IA à Lyon pour dirigeants · Axion-IA.com" })).toContain(
      "meta-titre-marque",
    );
  });
  it("mot-clé absent du metaTitle (P5), accents et casse ignorés", () => {
    expect(codes({ metaTitle: "Un guide complet pour les dirigeants de PME" })).toContain(
      "meta-titre-mot-cle",
    );
    expect(titreContientMotCle("FORMATION ia — lyon", "formation IA Lyon")).toBe(true);
  });
  it("méta-description vide ou hors 120-160", () => {
    expect(codes({ metaDescription: "" })).toContain("meta-description-longueur");
    expect(codes({ metaDescription: "d".repeat(161) })).toContain("meta-description-longueur");
  });
  it("H1 ou résidu Markdown dans le corps", () => {
    expect(codes({ bodyHtml: `<h1>T</h1>${H2}` })).toContain("h1-dans-le-corps");
    expect(codes({ bodyHtml: `${H2}<p>## Titre</p>` })).toContain("residu-markdown");
    expect(codes({ bodyHtml: `${H2}<p>un **mot** gras</p>` })).toContain("residu-markdown");
  });
  it("H2 : Sources et FAQ hors compte ; actualité RSS exemptée", () => {
    expect(codes({ bodyHtml: "<h2>A</h2><h2>B</h2><h2>Sources</h2>" })).toContain("h2-hors-bornes");
    expect(codes({ bodyHtml: "<h2>A</h2><p>x</p>", contentType: "blog_from_rss" })).not.toContain(
      "h2-hors-bornes",
    );
  });
});
