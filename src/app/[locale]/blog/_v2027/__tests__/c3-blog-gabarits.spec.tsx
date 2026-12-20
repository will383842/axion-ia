/**
 * Lot C3 : pagination du blog, vue d'ensemble des rubriques et les sept gabarits d'article en v2027.
 * Garde des valeurs interdites (textes ET sources), comportement de chaque gabarit, aperçu, aucun JavaScript client,
 * interrupteurs éteints.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import {
  sansCommentaires,
  trouverInterdits,
} from "../../../../../../tests/unit/refonte/outils/garde-valeurs";
import { REFONTE } from "@/lib/refonte/pages";

vi.mock("@/server/content-gen/blog/category-loader", () => ({
  getBlogCategoryCounts: async () => ({ "blog-audits-ia": 3 }),
  getBlogLatestArticleDate: async () => "2026-12-18T10:00:00.000Z",
  getDbArticlesByCategorySlug: async () => [],
  getRenderableBlogCategorySlugs: () => new Set<string>(),
}));

import { CorpsCategories2027 } from "../CorpsCategories";
import { CorpsArticle2027 } from "../CorpsArticle";
import { exempleArticle2027 } from "../exemple-gabarit-2027";
import {
  GABARITS_2027,
  adapterGabarit2027,
  gabarit2027,
  type EntreeGabarit2027,
} from "../gabarits-2027";

const DOSSIER = resolve(__dirname, "..");
const lire = (f: string) => readFileSync(resolve(DOSSIER, f), "utf8");
const texteDe = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<\/(?:p|li|h[1-6]|summary|div|dt|dd|small|span|b)>/g, ". ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");

/** Mots interdits au public pour le lot C3 (en plus du registre commun). */
const INTERDITS_C3 = /garanti|offert|certifi|qualiopi|grenoble|diagnostic\s+ia|axion-ia(?!\.com)/i;

const entree = (over: Partial<EntreeGabarit2027>): EntreeGabarit2027 => ({
  code: "analyse",
  html: "",
  sommaire: [],
  jsonLd: [],
  titre: "Titre",
  pageUrl: "https://axion-ia.com/fr/blog/x",
  categorie: "Rubrique",
  tags: [],
  ville: null,
  releve: null,
  faqItems: [],
  faqJsonLdParLaPage: false,
  dateMaj: "2026-12-19",
  ...over,
});

describe("C3 : interrupteurs et zéro JavaScript", () => {
  it("les clés du lot restent éteintes dans ce lot (rien n'est allumé ici)", () => {
    expect(REFONTE.pages["faq-thematique"]).toBe("ancienne");
    expect(REFONTE.pages["blog-rubrique"]).toBe("ancienne");
  });

  it("aucun fichier du lot n'est un composant client ni n'importe de bibliothèque d'effet", () => {
    for (const f of [
      "CorpsPage.tsx",
      "CorpsCategories.tsx",
      "gabarits-2027.tsx",
      "exemple-gabarit-2027.tsx",
      "../../faq/_v2027/CorpsThematiques.tsx",
    ]) {
      const src = lire(f);
      expect(src, f).not.toMatch(/["']use client["']/);
      expect(src, f).not.toMatch(/\buse(State|Effect|Ref)\b/);
    }
  });
});

describe("C3 : valeurs interdites", () => {
  it("les sources du lot ne contiennent aucun interdit (commentaires exclus)", () => {
    for (const f of [
      "CorpsPage.tsx",
      "CorpsCategories.tsx",
      "gabarits-2027.tsx",
      "exemple-gabarit-2027.tsx",
      "../../../../../public/refonte/pages/blog-gabarits.css",
      "../../faq/_v2027/CorpsThematiques.tsx",
    ]) {
      const src = sansCommentaires(lire(f));
      expect(src.match(INTERDITS_C3), f).toBeNull();
      expect(trouverInterdits(src), f).toEqual([]);
    }
  });

  it("le HTML rendu des sept aperçus est conforme et n'a qu'un seul H1", () => {
    for (const g of GABARITS_2027) {
      const html = renderToStaticMarkup(<CorpsArticle2027 {...exempleArticle2027(g)} />);
      const texte = texteDe(html);
      expect(texte.match(INTERDITS_C3), g).toBeNull();
      expect(trouverInterdits(texte), g).toEqual([]);
      expect((html.match(/<h1[\s>]/g) ?? []).length, g).toBe(1);
      expect(html).not.toMatch(/<script(?![^>]*ld\+json)/);
    }
  });
});

describe("C3 : vue d'ensemble des rubriques", () => {
  it("liste les cinq rubriques, un H1, un ItemList, un seul lien d'appel", async () => {
    const html = renderToStaticMarkup(await CorpsCategories2027());
    expect((html.match(/<h1[\s>]/g) ?? []).length).toBe(1);
    expect(html).toContain("/fr/blog/categorie/blog-audits-ia");
    expect(html).toContain("3 articles");
    expect(html).toContain('"ItemList"');
    expect(html.match(INTERDITS_C3)).toBeNull();
  });
});

describe("C3 : les sept gabarits", () => {
  it("un code inconnu, « guide » ou vide retombe sur l'analyse", () => {
    expect(gabarit2027("guide")).toBe("analyse");
    expect(gabarit2027(undefined)).toBe("analyse");
    expect(gabarit2027("faq")).toBe("faq");
  });

  it("analyse : rien ne change", () => {
    const e = entree({ html: "<h2 id='a'>A</h2><p>t</p>" });
    const s = adapterGabarit2027(e);
    expect(s.html).toBe(e.html);
    expect(s.ouverture).toBeNull();
  });

  it("sélection : options marquées, tableau en fin, ItemList, neutralité avec .com", () => {
    const s = adapterGabarit2027(
      entree({
        code: "selection",
        html:
          "<h2 id='a'>Option un</h2><p>x</p><h2 id='b'>Option deux</h2><p>y</p>" +
          "<table><tbody><tr><td>1</td></tr></tbody></table>",
      }),
    );
    expect(s.total).toBe(2);
    expect(s.html).toContain('data-option="auto"');
    expect(s.html).not.toContain("<table");
    const out = renderToStaticMarkup(
      <>
        {s.ouverture}
        {s.apresCorps}
      </>,
    );
    expect(out).toContain("<table");
    expect(out).toContain("Axion-IA.com");
    expect(JSON.stringify(s.jsonLd)).toBe("[]"); // pas de nœud principal : rien n'est inventé
  });

  it("comparatif : duel tiré du titre, tableau remonté, coches Oui / Non / Partiel dans le DOM", () => {
    const s = adapterGabarit2027(
      entree({
        code: "comparatif",
        titre: "Outil A ou Outil B",
        html: "<p>intro</p><table><tbody><tr><td>Oui</td><td>Partiel</td></tr></tbody></table>",
      }),
    );
    const out = renderToStaticMarkup(<>{s.ouverture}</>);
    expect(out).toContain("Outil A");
    expect(out).toContain("Outil B");
    expect(out).toContain("cellule--oui");
    expect(out).toContain("Partiel");
    expect(s.html).not.toContain("<table");
    expect(s.sommaire[0]?.title).toBe("Tableau récapitulatif");
  });

  it("comparatif : le titre du tableau resté seul dans le corps est retiré avec son entrée de sommaire", () => {
    const s = adapterGabarit2027(
      entree({
        code: "comparatif",
        titre: "Outil A ou Outil B",
        html: '<h2 id="tableau-recapitulatif">Tableau récapitulatif</h2><table><tbody><tr><td>Oui</td></tr></tbody></table><h2 id="quand">Quand choisir</h2><p>x</p>',
        sommaire: [
          { anchor: "tableau-recapitulatif", title: "Tableau récapitulatif" },
          { anchor: "quand", title: "Quand choisir" },
        ],
      }),
    );
    expect(s.html).not.toContain("Tableau récapitulatif");
    expect(s.sommaire.map((i) => i.title)).toEqual(["Tableau récapitulatif", "Quand choisir"]);
  });

  it("définition : sommaire masqué sous quatre entrées", () => {
    const court = adapterGabarit2027(
      entree({ code: "definition", sommaire: [{ anchor: "a", title: "A" }] }),
    );
    expect(court.sommaire).toEqual([]);
    const long = adapterGabarit2027(
      entree({
        code: "definition",
        sommaire: ["a", "b", "c", "d"].map((x) => ({ anchor: x, title: x })),
      }),
    );
    expect(long.sommaire).toHaveLength(4);
  });

  it("cas : tampon, fiche « Contexte », ville seulement si connue, aucune promesse chiffrée", () => {
    const s = adapterGabarit2027(
      entree({ code: "cas", categorie: "Cas d’usage", ville: "Lyon", html: "<p>x</p>" }),
    );
    const out = renderToStaticMarkup(<>{s.ouverture}</>);
    expect(out).toContain("Démarche concrète");
    expect(out).toContain("Lyon");
    expect(out).not.toMatch(/\d\s?%/);
  });

  it("FAQ : cartes repliables numérotées, la première ouverte ; JSON-LD seulement si la page n'émet pas le sien", () => {
    const items = [
      { question: "Par où commencer ?", answer: "Par la tâche la plus répétitive." },
      { question: "Faut-il changer d’outil ?", answer: "Pas forcément." },
    ];
    const seul = renderToStaticMarkup(
      <>{adapterGabarit2027(entree({ code: "faq", faqItems: items })).faq}</>,
    );
    expect((seul.match(/<details/g) ?? []).length).toBe(2);
    expect(seul).toContain("Les 2 questions");
    expect((seul.match(/"FAQPage"/g) ?? []).length).toBe(1);
    const page = renderToStaticMarkup(
      <>
        {adapterGabarit2027(entree({ code: "faq", faqItems: items, faqJsonLdParLaPage: true })).faq}
      </>,
    );
    expect(page).not.toContain("FAQPage");
  });

  it("chiffres : sans relevé, mise en page de l'analyse ; avec relevé, tout vient du relevé", () => {
    expect(adapterGabarit2027(entree({ code: "chiffres" })).ouverture).toBeNull();
    const s = adapterGabarit2027(
      entree({
        code: "chiffres",
        releve: {
          dateIso: "2026-10-01",
          total: 120,
          constats: [{ cle: "rgpd_concern", pct: 41 }],
          maturite: [{ valeur: "poc", pct: 30 }],
        },
      }),
    );
    const out = renderToStaticMarkup(
      <>
        {s.ouverture}
        {s.apresCorps}
      </>,
    );
    expect(out).toContain("41");
    expect(out).toContain("Données au");
    expect(out).toContain("120 répondants");
  });
});

describe("C3 : aperçu des sept gabarits", () => {
  it.each(GABARITS_2027.map((g) => [g]))(
    "%s se rend avec la feuille propre et le marqueur 2027",
    (g) => {
      const html = renderToStaticMarkup(<CorpsArticle2027 {...exempleArticle2027(g)} />);
      expect(html).toContain('data-refonte="2027"');
      if (g === "analyse") expect(html).not.toContain("blog-gabarits.css");
      else expect(html).toContain("blog-gabarits.css");
    },
  );
});
