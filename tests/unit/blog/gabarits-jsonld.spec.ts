/**
 * PR M-J1 — données structurées des gabarits d'articles. Ces tests rougissent si un nœud ou un
 * lien disparaît, ou si un gabarit cesse d'appeler le module. La V1 ne l'appelle jamais.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { sectionsDesEtapes } from "@/lib/blog/guide";
import {
  ajouterNoeud,
  ancrageFaq,
  baserSurObservatoire,
  howToDesEtapes,
  listeVisible,
  optionsAffichees,
  relierGraphe,
  termesDefinis,
} from "@/lib/seo/gabarits-articles-jsonld";

const pageUrl = "https://x.test/fr/blog/a";
const ctx = {
  pageUrl,
  locale: "fr",
  nom: "Titre",
  filAriane: [{ href: "/blog" }, { href: "/blog/a" }],
  photoAffichee: "/p.jpg",
};
const article = {
  "@type": "BlogPosting",
  "@id": `${pageUrl}#article`,
  image: { "@type": "ImageObject", url: "https://x.test/p.jpg" },
  mainEntityOfPage: { "@type": "WebPage", "@id": pageUrl },
};
type N = Record<string, unknown>;
const parType = (g: ReadonlyArray<object>, t: string) => (g as N[]).filter((n) => n["@type"] === t);

describe("relierGraphe", () => {
  const graphe = relierGraphe([article, { "@type": "FAQPage" }], ctx);

  it("un seul WebPage, relié à l'article, au fil d'Ariane, au site et à la photo", () => {
    expect(parType(graphe, "WebPage")).toEqual([
      expect.objectContaining({
        "@id": `${pageUrl}#webpage`,
        breadcrumb: { "@id": `${pageUrl}#breadcrumb` },
        isPartOf: { "@id": "https://x.test/#website" },
        primaryImageOfPage: { "@type": "ImageObject", url: "https://x.test/p.jpg" },
      }),
    ]);
    expect(parType(graphe, "BlogPosting")[0]!["mainEntityOfPage"]).toEqual({
      "@id": `${pageUrl}#webpage`,
    });
  });

  it("une seule FAQPage, identifiée et rattachée à l'article ; aucun BreadcrumbList", () => {
    expect(parType(graphe, "FAQPage")).toEqual([
      { "@type": "FAQPage", "@id": `${pageUrl}#faq`, about: { "@id": `${pageUrl}#article` } },
    ]);
    expect(parType(graphe, "BreadcrumbList")).toHaveLength(0);
  });

  it("ogImage différente de la photo affichée (ou photo de repli) : pas de primaryImageOfPage", () => {
    const og = { ...article, image: { "@type": "ImageObject", url: "https://x.test/og.jpg" } };
    for (const photoAffichee of ["/p.jpg", null]) {
      const g = relierGraphe([og], { ...ctx, photoAffichee });
      expect(parType(g, "WebPage")[0]).not.toHaveProperty("primaryImageOfPage");
    }
  });

  it("article sans @id (fichier) : en reçoit un ; image texte : pas de photo principale", () => {
    const g = relierGraphe([{ "@type": "Article", image: "https://x.test/api/og" }], ctx);
    expect(parType(g, "Article")[0]!["@id"]).toBe(`${pageUrl}#article`);
    expect(parType(g, "WebPage")[0]).not.toHaveProperty("primaryImageOfPage");
  });

  it("HowTo : ni totalTime ni estimatedCost", () => {
    const g = relierGraphe([{ "@type": "HowTo", totalTime: "PT6M", estimatedCost: {} }], ctx);
    expect(parType(g, "HowTo")[0]).not.toHaveProperty("totalTime");
    expect(parType(g, "HowTo")[0]).not.toHaveProperty("estimatedCost");
  });

  it("sans nœud principal : rien n'est ajouté", () => {
    expect(relierGraphe([], ctx)).toEqual([]);
    expect(ancrageFaq([], pageUrl)).toBeUndefined();
    expect(ajouterNoeud([], { "@type": "ItemList" })).toEqual([]);
  });
});

describe("nœuds par modèle", () => {
  it("HowTo : titres et textes affichés, entités décodées ; null sous deux étapes", () => {
    const html =
      '<h2 id="a">Étape 1 : Ouvrir</h2><p>Ouvrez&nbsp;l’outil.</p><h2 id="b">Étape 2 : Lire</h2><ul><li>Lisez.</li></ul><h2>Sources</h2><p>x</p>';
    const etapes = [
      { ancre: "a", titre: "Ouvrir" },
      { ancre: "b", titre: "Lire" },
    ];
    const base = { pageUrl, locale: "fr", nom: "Titre" };
    const howTo = howToDesEtapes({ ...base, etapes, sections: sectionsDesEtapes(html) })!;
    expect(howTo["@id"]).toBe(`${pageUrl}#howto`);
    expect(howTo["step"]).toEqual([
      expect.objectContaining({ name: "Ouvrir", text: "Ouvrez l’outil.", url: `${pageUrl}#a` }),
      expect.objectContaining({ name: "Lire", text: "Lisez." }),
    ]);
    expect(howTo).not.toHaveProperty("totalTime");
    expect(howToDesEtapes({ ...base, etapes: etapes.slice(0, 1), sections: ["x"] })).toBeNull();
  });

  it("classement : les h2 numérotés, dans l'ordre, sans note", () => {
    const liste = listeVisible({
      pageUrl,
      ancre: "classement",
      nom: "Titre",
      elements: optionsAffichees(
        '<h2 id="z" data-option="auto">Zapier</h2><h2>FAQ</h2><h2 data-option="auto">Make</h2>',
      ),
    })!;
    expect(liste["@id"]).toBe(`${pageUrl}#classement`);
    expect(liste["itemListElement"]).toEqual([
      { "@type": "ListItem", position: 1, name: "Zapier", url: `${pageUrl}#z` },
      { "@type": "ListItem", position: 2, name: "Make" },
    ]);
    expect(JSON.stringify(liste)).not.toMatch(/Review|Rating|Product|Offer/);
  });

  it("définition : réutilise l'@id du glossaire", () => {
    expect(termesDefinis(pageUrl, "fr", [{ slug: "rag", term: "RAG" }])[0]!["@id"]).toBe(
      "https://x.test/fr/glossaire/rag#term",
    );
  });

  it("chiffres : ajoute le jeu de données sans retirer les sources", () => {
    const g = baserSurObservatoire([{ ...article, isBasedOn: [{ url: "u" }] }], pageUrl, "fr");
    expect((g[0] as N)["isBasedOn"]).toEqual([
      { url: "u" },
      { "@id": "https://x.test/fr/observatoire-ia#dataset" },
    ]);
  });
});

describe("branchement dans les gabarits", () => {
  const lire = (nom: string) =>
    readFileSync(`src/components/article-v2/gabarits/Gabarit${nom}.tsx`, "utf8");

  it.each(["Actualite", "GuidePilier"])(
    "%s relie le graphe, la FAQ et les articles liés",
    (nom) => {
      expect(lire(nom)).toContain("relierGraphe(");
      expect(lire(nom)).toContain("ancrage={ancrageFaq(p.jsonLd, p.pageUrl)}");
      expect(lire(nom)).toContain("jsonLdId={`${p.pageUrl}#a-lire-aussi`}");
    },
  );

  // Les huit gabarits du blog : leurs nœuds propres sont rendus par `_v2027/gabarits/`.
  it.each([
    ["guide", "howToDesEtapes("],
    ["comparatif", "listeVisible("],
    ["selection", "listeVisible("],
    ["cas", "contentLocation"],
    ["definition", "termesDefinis("],
    ["chiffres", "baserSurObservatoire("],
  ])("%s ajoute son nœud", (nom, appel) => {
    expect(readFileSync(`src/app/[locale]/blog/_v2027/gabarits/${nom}.tsx`, "utf8")).toContain(
      appel,
    );
  });

  it("les pages (donc la V1) n'appellent jamais le module", () => {
    for (const route of ["blog", "guides", "actualites"]) {
      const src = readFileSync(`src/app/[locale]/${route}/[slug]/page.tsx`, "utf8");
      expect(src).not.toContain("gabarits-articles-jsonld");
    }
  });
});
