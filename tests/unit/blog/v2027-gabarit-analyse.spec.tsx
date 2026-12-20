import { describe, expect, it } from "vitest";
import { GABARITS_ARTICLE } from "@/server/content-gen/blog/gabarits";
import { GABARITS_2027 } from "@/app/[locale]/blog/_v2027/gabarits";
import { preparerAnalyse2027 } from "@/app/[locale]/blog/_v2027/gabarits/analyse";

const entree = (html: string) => ({
  html,
  titre: "T",
  categorySlug: null,
  villeNom: null,
  pageUrl: "https://axion-ia.com/fr/blog/x",
});
const h2 = (id: string, t: string) => `<h2 id="${id}">${t}</h2><p>texte ${id}</p>`;

describe("gabarits v2027", () => {
  it("les 8 clés de GABARITS_ARTICLE existent", () => {
    for (const g of GABARITS_ARTICLE) expect(typeof GABARITS_2027[g]).toBe("function");
  });

  it("Analyse : feuille, texte conservé, citation et trio habillés", () => {
    const html =
      h2("a", "Le constat") +
      "<blockquote><p>Une citation.</p></blockquote>" +
      h2("b", "Ce qui change") +
      h2("c", "Notre lecture") +
      "<ul><li><b>À retenir</b> un</li><li><b>À surveiller</b> deux</li><li><b>À faire</b> trois</li></ul>" +
      h2("d", "Sources") +
      h2("e", "Fin");
    const s = preparerAnalyse2027(entree(html));
    expect(s.feuille).toBe("blog-gabarit-analyse");
    const tout = s.blocs.map((b) => (b.type === "html" ? b.html : "")).join("");
    for (const t of ["Le constat", "Une citation.", "Ce qui change", "À retenir", "trois", "Fin"])
      expect(tout).toContain(t);
    expect(tout).toContain('class="bl-cit"');
    expect(tout).toContain('class="g-trio"');
    expect(tout).toContain("01 / 05");
  });

  it("pas de trio hors de Notre lecture", () => {
    const html =
      h2("a", "Le constat") +
      "<ul><li>un</li><li>deux</li><li>trois</li></ul>" +
      h2("c", "Notre lecture") +
      "<p>Pas de liste ici.</p>" +
      h2("d", "Annexe") +
      "<ul><li>un</li><li>deux</li><li>trois</li></ul>";
    const tout = preparerAnalyse2027(entree(html))
      .blocs.map((b) => (b.type === "html" ? b.html : ""))
      .join("");
    expect(tout).not.toContain("g-trio");
  });

  it("corps sans H2 : un seul bloc, rien de perdu", () => {
    const s = preparerAnalyse2027(entree("<p>Seul.</p>"));
    expect(s.blocs).toEqual([{ type: "html", html: "<p>Seul.</p>" }]);
  });

  it("pas de trio hors de « Notre lecture »", () => {
    const trois = "<ul><li>un</li><li>deux</li><li>trois</li></ul>";
    const html = h2("a", "Le constat") + trois + h2("b", "Notre lecture") + "<p>sans liste</p>";
    const s = preparerAnalyse2027(entree(html));
    const tout = s.blocs.map((b) => (b.type === "html" ? b.html : "")).join("");
    expect(tout).not.toContain("g-trio");
  });
});
