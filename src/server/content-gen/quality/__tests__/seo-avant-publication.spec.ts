import { describe, expect, it } from "vitest";

import { metaTitleDepuisQuestion } from "../../chaine/branchement/adaptateurs";
import { chargeUtilePlan365 } from "../../plan-365/plan-365";
import { PLAN_365 } from "../../plan-365/donnees";
import { preparerMetas } from "../metas-publication";
import {
  controlerSeoAvantPublication,
  motCleJugeable,
  titreContientMotCle,
} from "../seo-avant-publication";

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
  it("code exclu : « # commentaire » ou « **kwargs » dans <pre>/<code> ne bloque pas", () => {
    expect(codes({ bodyHtml: `${H2}<pre><code># installer\nf(**kw**)</code></pre>` })).toEqual([]);
  });
  it("« IA » vaut « intelligence artificielle » (même règle que preparerMetas)", () => {
    expect(
      codes({
        metaTitle: "Audit IA à Grenoble : par où commencer en PME",
        motCle: "audit intelligence artificielle Grenoble",
      }),
    ).toEqual([]);
  });
  it("types hors article : ni longueurs, ni H2, ni mot-clé (rien en amont ne les garantit)", () => {
    expect(
      codes({
        contentType: "glossary_term",
        metaTitle: "Court",
        metaDescription: "court",
        bodyHtml: "<p>x</p>",
      }),
    ).toEqual([]);
    expect(codes({ contentType: "glossary_term", bodyHtml: "<p>**gras**</p>" })).toContain(
      "residu-markdown",
    );
  });
  it("qa_derived : le H1 de la question, voulu dans le corps, ne retient pas la page", () => {
    const corps =
      '<h1 class="faq-title">Combien coûte un audit IA ?</h1><p>Réponse.</p>' +
      '<script type="application/ld+json">{"a":"# titre **x**"}</script>';
    expect(codes({ contentType: "qa_derived", bodyHtml: corps })).toEqual([]);
    expect(codes({ bodyHtml: `<h1>T</h1>${H2}` })).toContain("h1-dans-le-corps");
  });
  it("guide pilier : jusqu'à 15 H2 (plafond du générateur), 16 retenus", () => {
    const n = (k: number) => Array.from({ length: k }, (_, i) => `<h2>S${i}</h2><p>x</p>`).join("");
    expect(codes({ contentType: "guide_pilier", bodyHtml: n(12) })).toEqual([]);
    expect(codes({ contentType: "guide_pilier", bodyHtml: n(16) })).toContain("h2-hors-bornes");
    expect(codes({ bodyHtml: n(9) })).toContain("h2-hors-bornes");
  });
  it("« # » isolé en fin de bloc suivi d'un autre bloc : pas un titre Markdown", () => {
    expect(
      codes({ bodyHtml: `${H2}<p>Le langage <strong>#</strong></p><p>IA en PME</p>` }),
    ).toEqual([]);
  });
  it("mot-clé = titre imposé ou plus long qu'un metaTitle : non jugé", () => {
    expect(
      motCleJugeable(
        "Faut-il changer nos ordinateurs pour utiliser l'IA ?",
        "Faut-il changer nos ordinateurs pour utiliser l'IA ?",
      ),
    ).toBe(false);
    expect(motCleJugeable("x".repeat(61), null)).toBe(false);
    expect(motCleJugeable("formation IA Lyon", "Un titre")).toBe(true);
  });
  it("plan 365 (20 articles/jour) : aucun sujet retenu par les métas de la chaîne", () => {
    const vide = {
      titres: new Set<string>(),
      metaTitres: new Set<string>(),
      metaDescriptions: new Set<string>(),
    };
    const retenus = PLAN_365.filter((s) => {
      const charge = chargeUtilePlan365(s);
      const m = preparerMetas(
        {
          title: s.question,
          metaTitle: metaTitleDepuisQuestion(s.question),
          metaDescription: "d".repeat(150),
          motCle: charge.inputPayload.primaryKeyword,
        },
        vide,
      );
      return (
        controlerSeoAvantPublication({
          contentType: charge.contentType,
          title: m.title,
          metaTitle: m.metaTitle,
          metaDescription: m.metaDescription,
          bodyHtml: H2,
          motCle: charge.inputPayload.primaryKeyword,
        }).length > 0
      );
    });
    expect(retenus.map((s) => s.id)).toEqual([]);
  });
});
