// Vagues V5b et V6a — longueurs et mots interdits des titres et descriptions posés.
// Bornes : title ≤ 60, description ≤ 160 (aucune borne assouplie).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CLIENT_SECTORS } from "@/content/sectors";
import { SECTEURS_SEO } from "@/content/sectors-seo";
import { FAQ_CATEGORIES } from "@/content/faq-categories";
import { COMPARISONS } from "@/content/comparaisons";
import {
  ALL_GLOSSARY_TERMS_EXTENDED,
  glossaryMetaDescription,
  glossaryMetaTitle,
} from "@/content/glossary-extension";
import { HUB_META_DESCRIPTION, HUB_META_TITRE } from "@/content/equipe/hub";
import { WILLIAMS_META_DESCRIPTION, WILLIAMS_TITRE_SEO } from "@/content/equipe/williams";
import fr from "@/messages/fr.json";

const TITRE_MAX = 60;
const DESCRIPTION_MAX = 160;
const INTERDITS = [
  /Grenoble/i,
  /freelance/i,
  /générée par IA/i,
  /Aucun gain garanti/i,
  /appel de cadrage/i,
  /son équipe/i,
];

function controler(nom: string, titre: string | undefined, description: string | undefined) {
  expect(titre, `${nom} : titre absent`).toBeTruthy();
  expect(description, `${nom} : description absente`).toBeTruthy();
  expect(titre!.length, `${nom} : titre ${titre!.length} car.`).toBeLessThanOrEqual(TITRE_MAX);
  expect(
    description!.length,
    `${nom} : description ${description!.length} car.`,
  ).toBeLessThanOrEqual(DESCRIPTION_MAX);
  for (const re of INTERDITS) {
    expect(titre, nom).not.toMatch(re);
    expect(description, nom).not.toMatch(re);
  }
}

const lire = (p: string) => readFileSync(p, "utf8");

describe("V5b — sites web augmentés (pages en dur)", () => {
  const pages = [
    "",
    "chatbot-rag",
    "creer-saas-ia",
    "plateforme-native",
    "magento",
    "personnalisation",
    "prestashop",
    "recherche-semantique",
    "recommandation",
    "sans-refonte",
    "shopify",
    "woocommerce",
    "wordpress",
  ];
  for (const p of pages) {
    it(`/sites-web-augmentes/${p}`, () => {
      const src = lire(`src/app/[locale]/sites-web-augmentes/${p ? `${p}/` : ""}page.tsx`);
      const titre = /title:\s*isFr\s*\?\s*"([^"\n]*)"/.exec(src)?.[1];
      const description = /description:\s*isFr\s*\?\s*"([^"\n]*)"/.exec(src)?.[1];
      controler(p || "hub", titre, description);
    });
  }
});

describe("V5b — gabarits à champs additifs", () => {
  for (const s of CLIENT_SECTORS) {
    it(`secteur ${s.slug}`, () =>
      controler(s.slug, SECTEURS_SEO[s.slug]?.titreMeta, SECTEURS_SEO[s.slug]?.descriptionMeta));
  }
  for (const c of FAQ_CATEGORIES.filter((x) => x.titreMeta)) {
    it(`FAQ ${c.slug}`, () => controler(c.slug, c.titreMeta, c.descriptionMeta));
  }
  for (const c of COMPARISONS.filter((x) => x.titreMeta)) {
    it(`comparatif ${c.slug}`, () => controler(c.slug, c.titreMeta, c.descriptionMeta));
  }
});

describe("V5b — glossaire : règle de titre et de description", () => {
  it("aucune des fiches au-delà de 60 caractères, aucun titre en double", () => {
    const titres = ALL_GLOSSARY_TERMS_EXTENDED.map((t) => glossaryMetaTitle(t.term));
    for (const t of titres) expect(t.length, t).toBeLessThanOrEqual(TITRE_MAX);
    expect(new Set(titres).size).toBe(titres.length);
  });
  it("aucune description au-delà de 160 caractères", () => {
    for (const t of ALL_GLOSSARY_TERMS_EXTENDED) {
      const d = glossaryMetaDescription(t.slug, t.definition);
      expect(d.length, t.slug).toBeLessThanOrEqual(DESCRIPTION_MAX);
    }
  });
  it("les trois descriptions écrites à la main sont servies telles quelles", () => {
    expect(glossaryMetaDescription("automatisation", "x".repeat(300))).toMatch(
      /^L’automatisation confie à un logiciel/,
    );
  });
});

describe("V6a — entité, médias", () => {
  it("équipe et Williams", () => {
    controler("equipe", HUB_META_TITRE, HUB_META_DESCRIPTION);
    controler("williams", WILLIAMS_TITRE_SEO, WILLIAMS_META_DESCRIPTION);
  });
  it("presse", () => controler("presse", fr.press.metaTitle, fr.press.metaDescription));
  it("a-propos", () => {
    const src = lire("src/app/[locale]/a-propos/page.tsx");
    const titre = /TITRE_FR = "([^"]+)"/.exec(src)?.[1];
    controler("a-propos", titre, "x");
  });
  it("actualités et blog (pages en dur)", () => {
    const a = lire("src/app/[locale]/actualites/page.tsx");
    controler(
      "actualites",
      /title: "(Actualités IA pour dirigeants[^"]*)"/.exec(a)?.[1],
      /description:\s*\n?\s*"(Les nouveautés de l’IA[^"]*)"/.exec(a)?.[1],
    );
    const b = lire("src/app/[locale]/blog/_views/BlogListingView.tsx");
    controler(
      "blog",
      /"(Blog IA pour les dirigeants[^"]*)"/.exec(b)?.[1],
      /"(Des guides, analyses et définitions[^"]*)"/.exec(b)?.[1],
    );
  });
});
