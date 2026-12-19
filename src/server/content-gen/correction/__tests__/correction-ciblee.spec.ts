import { describe, expect, it } from "vitest";
import {
  appliquerRemplacements,
  lireReponseCorrection,
  partCouverte,
  retirerSources,
  sortieCorrigeable,
  versionsPourSortie,
} from "../correction-ciblee";
import { VERSIONS_MAX } from "../versions";

const HTML =
  "<h2>Premier</h2><p>Le premier paragraphe reste tel quel, sans aucun changement.</p>" +
  "<h2>Second</h2><p>Un chiffre faux de 42 pour cent dans ce passage précis.</p>" +
  "<p>Texte avec&nbsp;une espace insécable dans ce passage.</p>";

const COLONNES = {
  qualityScore: 80,
  seoScore: 80,
  readabilityScore: 70,
  plagiarismScore: null,
  doctrineCheckPassed: true,
  factCheckScore: null,
  editorialScore: null,
};

describe("sortieCorrigeable", () => {
  it("accepte un type de la liste avec titre et corps", () => {
    expect(sortieCorrigeable("blog_from_title", { title: "T", bodyHtml: "<p>x</p>" })).toBe(true);
  });
  it("refuse un autre type, un corps vide ou une sortie absente", () => {
    expect(sortieCorrigeable("guide_pilier", { title: "T", bodyHtml: "<p>x</p>" })).toBe(false);
    expect(sortieCorrigeable("blog_article", { title: "T", bodyHtml: " " })).toBe(false);
    expect(sortieCorrigeable("blog_article", null)).toBe(false);
  });
});

describe("appliquerRemplacements", () => {
  it("remplace un passage unique et laisse le reste identique", () => {
    const r = appliquerRemplacements(HTML, [
      { cherche: "Un chiffre faux de 42 pour cent", remplace: "Un chiffre exact" },
    ]);
    expect(r.appliques).toBe(1);
    expect(r.html).toBe(HTML.replace("Un chiffre faux de 42 pour cent", "Un chiffre exact"));
  });
  it("refuse un passage introuvable", () => {
    const r = appliquerRemplacements(HTML, [
      { cherche: "ce passage n'existe pas du tout", remplace: "x" },
    ]);
    expect(r.appliques).toBe(0);
    expect(r.refuses[0]?.motif).toMatch(/introuvable/);
    expect(r.html).toBe(HTML);
  });
  it("refuse un passage ambigu", () => {
    const h = "<p>Une phrase répétée ici.</p><p>Une phrase répétée ici.</p>";
    const r = appliquerRemplacements(h, [
      { cherche: "Une phrase répétée ici.", remplace: "Autre" },
    ]);
    expect(r.refuses[0]?.motif).toMatch(/ambigu/);
    expect(r.html).toBe(h);
  });
  it("refuse un passage trop court", () => {
    const r = appliquerRemplacements(HTML, [{ cherche: "Second", remplace: "Autre" }]);
    expect(r.refuses[0]?.motif).toMatch(/trop court/);
  });
  it("refuse un remplacement qui chevauche un autre", () => {
    const r = appliquerRemplacements(HTML, [
      { cherche: "Un chiffre faux de 42 pour cent", remplace: "A" },
      { cherche: "faux de 42 pour cent dans ce passage", remplace: "B" },
    ]);
    expect(r.appliques).toBe(1);
    expect(r.refuses[0]?.motif).toMatch(/chevauche/);
  });
  it("n'interprète pas $& dans le remplacement", () => {
    const r = appliquerRemplacements(HTML, [
      { cherche: "Un chiffre faux de 42 pour cent", remplace: "coûte $& et $1 et $$" },
    ]);
    expect(r.html).toContain("coûte $& et $1 et $$");
  });
  it("retrouve un passage malgré &nbsp; et espaces équivalents", () => {
    const r = appliquerRemplacements(HTML, [
      { cherche: "Texte avec une espace insécable dans", remplace: "Texte corrigé dans" },
    ]);
    expect(r.appliques).toBe(1);
    expect(r.html).toContain("Texte corrigé dans ce passage");
  });
  it("applique plusieurs remplacements dans le désordre", () => {
    const r = appliquerRemplacements(HTML, [
      { cherche: "Texte avec&nbsp;une espace insécable", remplace: "Fin" },
      { cherche: "Le premier paragraphe reste tel quel", remplace: "Début" },
    ]);
    expect(r.appliques).toBe(2);
    expect(r.html).toContain("<p>Début, sans aucun");
    expect(r.html).toContain("<p>Fin dans ce passage.</p>");
  });
  it("mesure l'étendue couverte", () => {
    const r = appliquerRemplacements(HTML, [
      { cherche: HTML.slice(0, HTML.length - 5), remplace: "x" },
    ]);
    expect(partCouverte(HTML, r.couvert)).toBeGreaterThan(0.5);
  });
  it("refuse une URL absente de l'article et de la consigne", () => {
    const r = appliquerRemplacements(HTML, [
      { cherche: "Un chiffre faux de 42 pour cent", remplace: "voir https://exemple.invalid/x" },
    ]);
    expect(r.refuses[0]?.motif).toMatch(/URL/);
  });
  it("accepte une URL donnée par la consigne", () => {
    const r = appliquerRemplacements(
      HTML,
      [{ cherche: "Un chiffre faux de 42 pour cent", remplace: "voir https://exemple.invalid/x" }],
      { urlsAutoriseesDans: "Ajoutez https://exemple.invalid/x" },
    );
    expect(r.appliques).toBe(1);
  });
  it("refuse de créer, retirer ou changer un jeton de prix", () => {
    const h = "<p>Le tarif est {{price:formation}} par personne ici.</p>";
    expect(
      appliquerRemplacements(h, [
        { cherche: "Le tarif est {{price:formation}} par", remplace: "Le tarif est 990 € par" },
      ]).refuses,
    ).toHaveLength(1);
    expect(
      appliquerRemplacements(h, [
        {
          cherche: "Le tarif est {{price:formation}} par",
          remplace: "Le tarif est {{price:autre}} par",
        },
      ]).refuses,
    ).toHaveLength(1);
    expect(
      appliquerRemplacements(h, [
        {
          cherche: "Le tarif est {{price:formation}} par",
          remplace: "Le prix est {{price:formation}} par",
        },
      ]).appliques,
    ).toBe(1);
  });
  it("refuse une mention « (source : … ) » ajoutée", () => {
    const r = appliquerRemplacements(HTML, [
      { cherche: "Un chiffre faux de 42 pour cent", remplace: "Un chiffre (source : Axion-IA)" },
    ]);
    expect(r.refuses).toHaveLength(1);
  });
});

describe("retirerSources", () => {
  const h =
    '<p>Voir <a href="https://a.example/x">la page A</a> et <a href="https://b.example/">B</a>.</p>' +
    '<section id="sources-axion"><h2>Sources</h2><ul><li><a href="https://a.example/x">A</a></li><li><a href="https://b.example/">B</a></li></ul></section>';
  it("garde le texte du lien et retire le <li> de la section Sources", () => {
    const r = retirerSources(h, ["https://a.example/x"]);
    expect(r).toContain("Voir la page A et");
    expect(r).not.toContain("a.example");
    expect(r).toContain('<li><a href="https://b.example/">B</a></li>');
  });
  it("retire la liste devenue vide", () => {
    const r = retirerSources(h, ["https://a.example/x", "https://b.example"]);
    expect(r).not.toContain("<ul>");
  });
  it("ne change rien sans URL", () => {
    expect(retirerSources(h, [])).toBe(h);
  });
});

describe("lireReponseCorrection", () => {
  it("lit une réponse valide avec valeurs par défaut", () => {
    const r = lireReponseCorrection('{"remplacements":[{"cherche":"a","remplace":"b"}]}');
    expect(r?.remplacements).toHaveLength(1);
    expect(r?.nonTraites).toEqual([]);
  });
  it("rend null pour un JSON illisible", () => {
    expect(lireReponseCorrection("pas du json")).toBeNull();
    expect(lireReponseCorrection('{"remplacements":"non"}')).toBeNull();
  });
});

describe("versionsPourSortie", () => {
  const prev = { title: "T", bodyHtml: "<p>x</p>", judgeIssues: "à retirer" };
  const maintenant = new Date("2026-12-19T10:00:00Z");
  it("ajoute une version sans judgeIssues ni imbrication", () => {
    const v1 = versionsPourSortie(prev, COLONNES, { ajouter: true, maintenant });
    expect(v1).toHaveLength(1);
    expect(v1[0]!.sortie["judgeIssues"]).toBeUndefined();
    const v2 = versionsPourSortie({ ...prev, versionsPrecedentes: v1 }, COLONNES, {
      ajouter: true,
      maintenant,
    });
    expect(v2).toHaveLength(2);
    expect(v2[0]!.sortie["versionsPrecedentes"]).toBeUndefined();
  });
  it("borne à 5 versions", () => {
    let courant: Record<string, unknown> = prev;
    for (let i = 0; i < 8; i++) {
      courant = {
        ...prev,
        versionsPrecedentes: versionsPourSortie(courant, COLONNES, { ajouter: true, maintenant }),
      };
    }
    expect((courant["versionsPrecedentes"] as unknown[]).length).toBe(VERSIONS_MAX);
  });
  it("hérite sans ajouter quand ce n'est pas une demande humaine", () => {
    const v1 = versionsPourSortie(prev, COLONNES, { ajouter: true, maintenant });
    const h = versionsPourSortie({ ...prev, versionsPrecedentes: v1 }, COLONNES, {
      ajouter: false,
      maintenant,
    });
    expect(h).toHaveLength(1);
  });
});
