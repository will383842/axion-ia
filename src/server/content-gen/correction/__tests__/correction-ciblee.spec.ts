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

describe("durcissement F135c", () => {
  const CH = "Un chiffre faux de 42 pour cent";
  it("contrôle les liens //hote comme http(s)", () => {
    const r = appliquerRemplacements(HTML, [{ cherche: CH, remplace: "voir //pirate.invalid/x" }]);
    expect(r.refuses[0]?.motif).toMatch(/URL/);
    const ok = appliquerRemplacements(
      HTML,
      [{ cherche: CH, remplace: "voir //exemple.invalid/x" }],
      { urlsAutoriseesDans: "Ajoutez https://exemple.invalid/x" },
    );
    expect(ok.appliques).toBe(1);
  });
  it("refuse des accolades {{ }} déséquilibrées dans cherche ou remplace", () => {
    const h = "<p>Le tarif est {{price:formation}} par personne ici.</p>";
    expect(
      appliquerRemplacements(h, [{ cherche: "tarif est {{price:formation", remplace: "tarif est" }])
        .refuses[0]?.motif,
    ).toMatch(/accolades/);
    expect(
      appliquerRemplacements(h, [
        { cherche: "Le tarif est {{price:formation}} par", remplace: "Le tarif est {{ par" },
      ]).refuses[0]?.motif,
    ).toMatch(/accolades/);
    expect(
      appliquerRemplacements(h, [{ cherche: "formation}} par personne ici", remplace: "x" }])
        .refuses,
    ).toHaveLength(1);
  });
  it("ne s'emballe pas sur 200 insécables (pas d'explosion du regex de repli)", () => {
    const h = `<p>Alpha${"\u00a0".repeat(200)}Gamma sans la suite attendue ici</p>`;
    const t0 = Date.now();
    const r = appliquerRemplacements(h, [
      { cherche: "Alpha Beta Gamma delta epsilon", remplace: "x" },
    ]);
    expect(Date.now() - t0).toBeLessThan(500);
    expect(r.refuses[0]?.motif).toMatch(/introuvable/);
    const ok = appliquerRemplacements(h, [{ cherche: "Alpha Gamma sans la suite", remplace: "Z" }]);
    expect(ok.appliques).toBe(1);
  });
  it("borne le total inséré (50 % du corps, minimum 4000)", () => {
    const r = appliquerRemplacements(HTML, [{ cherche: CH, remplace: "y".repeat(4001) }]);
    expect(r.refuses[0]?.motif).toMatch(/trop long/);
    const ok = appliquerRemplacements(HTML, [{ cherche: CH, remplace: "y".repeat(4000) }]);
    expect(ok.appliques).toBe(1);
    const grand = `<p>${"mot ".repeat(5000)}</p><p>${CH} ici.</p>`;
    expect(
      appliquerRemplacements(grand, [{ cherche: CH, remplace: "y".repeat(9000) }]).appliques,
    ).toBe(1);
  });
  it("retire le <p> ou <li> vidé par un remplace vide, pas ceux d'avant", () => {
    const h =
      "<p></p><ul><li></li><li>Un élément à supprimer entièrement ici</li><li>Reste</li></ul>" +
      "<p>Un paragraphe à supprimer entièrement ici</p><p>Fin</p>";
    const r = appliquerRemplacements(h, [
      { cherche: "Un élément à supprimer entièrement ici", remplace: "" },
      { cherche: "Un paragraphe à supprimer entièrement ici", remplace: "" },
    ]);
    expect(r.html).toBe("<p></p><ul><li></li><li>Reste</li></ul><p>Fin</p>");
  });
  it("ne compte pas un remplacement identique à l'original", () => {
    const r = appliquerRemplacements(HTML, [{ cherche: CH, remplace: CH }]);
    expect(r.appliques).toBe(0);
    expect(r.html).toBe(HTML);
  });
  it("retirerSources ne vise pas « Sources de financement »", () => {
    const h =
      '<h2>Sources de financement</h2><ul><li><a href="https://a.example/x">A</a></li></ul>' +
      '<h2>Sources</h2><ul><li><a href="https://a.example/x">A</a></li><li><a href="https://b.example/">B</a></li></ul>';
    const r = retirerSources(h, ["https://a.example/x"]);
    expect(r).toContain("<h2>Sources de financement</h2><ul><li>A</li></ul>");
    expect(r).toContain('<h2>Sources</h2><ul><li><a href="https://b.example/">B</a></li></ul>');
  });
  it("retirerSources garde les <li> de la liste avant la section Sources", () => {
    const h =
      '<ul><li><a href="https://a.example/x">A</a></li></ul><h2>Sources</h2><ul><li><a href="https://a.example/x">A</a></li></ul>';
    const r = retirerSources(h, ["https://a.example/x"]);
    expect(r).toBe("<ul><li>A</li></ul><h2>Sources</h2>");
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

describe("item 4 : retirer un jeton de prix est permis", () => {
  const h =
    "<p>Intro assez longue pour le test.</p><p>Le tarif est {{price:formation}} par personne ici.</p><p>Fin de l'article assez longue.</p>";
  it("retirer un paragraphe qui porte un jeton : accepté", () => {
    const r = appliquerRemplacements(h, [
      { cherche: "Le tarif est {{price:formation}} par personne ici.", remplace: "" },
    ]);
    expect(r.refuses).toEqual([]);
    expect(r.html).toBe(
      "<p>Intro assez longue pour le test.</p><p>Fin de l'article assez longue.</p>",
    );
  });
  it("retirer la phrase sans montant : accepté", () => {
    const r = appliquerRemplacements(h, [
      {
        cherche: "Le tarif est {{price:formation}} par personne ici.",
        remplace: "Le tarif est précisé sur la page des offres.",
      },
    ]);
    expect(r.refuses).toEqual([]);
    expect(r.appliques).toBe(1);
  });
  it("un montant en chiffres à la place du jeton retiré : refusé", () => {
    const r = appliquerRemplacements(h, [
      {
        cherche: "Le tarif est {{price:formation}} par personne ici.",
        remplace: "Le tarif est 1 490 euros par personne ici.",
      },
    ]);
    expect(r.refuses[0]?.motif).toMatch(/montant/);
  });
  it("jeton ajouté ou modifié : refusé", () => {
    expect(
      appliquerRemplacements(h, [
        {
          cherche: "Le tarif est {{price:formation}} par personne ici.",
          remplace: "Le tarif est {{price:formation}} et {{price:autre}} par personne.",
        },
      ]).refuses,
    ).toHaveLength(1);
    expect(
      appliquerRemplacements(h, [
        {
          cherche: "Intro assez longue pour le test.",
          remplace: "Intro avec {{price:nouveau}} pour le test.",
        },
      ]).refuses,
    ).toHaveLength(1);
  });
  it("jeton coupé (accolades déséquilibrées) : refusé", () => {
    expect(
      appliquerRemplacements(h, [{ cherche: "tarif est {{price:formation", remplace: "tarif est" }])
        .refuses,
    ).toHaveLength(1);
  });
});

describe("item 10 : balises vides imbriquées créées par une suppression", () => {
  it("<p><strong>…</strong></p> vidé : tout l'emballage part, pas les balises vides d'avant", () => {
    const h =
      "<p></p><p>Avant assez long pour le test.</p><p><strong>Phrase à retirer entièrement ici.</strong></p><p>Après assez long pour le test.</p>";
    const r = appliquerRemplacements(h, [
      { cherche: "Phrase à retirer entièrement ici.", remplace: "" },
    ]);
    expect(r.html).toBe(
      "<p></p><p>Avant assez long pour le test.</p><p>Après assez long pour le test.</p>",
    );
  });
  it("un conteneur qui garde d'autre texte reste en place", () => {
    const h = "<p><strong>Phrase à retirer entièrement ici.</strong> Et la suite reste là.</p>";
    const r = appliquerRemplacements(h, [
      { cherche: "Phrase à retirer entièrement ici.", remplace: "" },
    ]);
    expect(r.html).toBe("<p> Et la suite reste là.</p>");
  });
  it("<li><p><em>…</em></p></li> imbriqué", () => {
    const h =
      "<ul><li>Garder cet élément de liste.</li><li><p><em>Élément à retirer complètement.</em></p></li></ul>";
    const r = appliquerRemplacements(h, [
      { cherche: "Élément à retirer complètement.", remplace: "" },
    ]);
    expect(r.html).toBe("<ul><li>Garder cet élément de liste.</li></ul>");
  });
});
