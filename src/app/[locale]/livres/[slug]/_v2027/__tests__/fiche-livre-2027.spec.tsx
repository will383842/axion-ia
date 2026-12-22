// Fiche d'un livre v2027 : rien n'est retiré de l'ancienne fiche (h1, réponse, résumé entier, extraits, auteur,
// catégories, éditeur), le JSON-LD Book est celui de `buildLivreJsonLd`, aucun bouton d'achat tant que le livre
// n'est pas en vente, feuille de page sans couleur en dur.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { LIVRES, estPublie, type Livre } from "@/content/livres";

import { CorpsFicheLivre2027 } from "../Corps";

const propre = (html: string): string =>
  html
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");

describe.each(LIVRES.map((l) => [l.slug, l] as const))("/fr/livres/%s v2027", (_slug, livre) => {
  const html = renderToStaticMarkup(<CorpsFicheLivre2027 livre={livre} />);
  const texte = propre(html);

  it("marqueur de bascule et clé de page", () => {
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain('data-page="livre-fiche"');
  });

  it("un seul h1 : « titre : sous-titre », mot pour mot", () => {
    expect(html.match(/<h1/g)).toHaveLength(1);
    const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1];
    expect(propre(h1 ?? "").trim()).toBe(`${livre.title} : ${livre.subtitle}`);
  });

  it("réponse directe, résumé entier, tous les extraits, bio, catégories, éditeur", () => {
    expect(html).toContain("data-en-bref");
    expect(texte).toContain(livre.reponse ?? livre.hook);
    for (const p of livre.summary) expect(texte).toContain(p);
    for (const e of livre.excerpts) {
      expect(texte.replace(/\s+/g, " ")).toContain(e.title.replace(", ", ", "));
      for (const p of e.body) expect(texte).toContain(p);
    }
    expect(texte).toContain(livre.authorBio);
    for (const c of livre.categories) expect(texte).toContain(c);
    expect(texte).toContain(livre.publisher);
    expect(texte).toContain(livre.editionLabel);
    if (livre.pageCount !== null) expect(texte).toContain(String(livre.pageCount));
  });

  it("liens internes : fiche de l'auteur, hub, fil d'Ariane", () => {
    if (livre.author.url !== null) expect(html).toContain(`href="${livre.author.url}"`);
    expect(html).toContain('href="/fr/livres"');
    expect(html).toContain("BreadcrumbList");
  });

  it("JSON-LD Book identique à buildLivreJsonLd, aucun HowTo", () => {
    expect(html).toContain('"@type":"Book"');
    expect(html).toContain(`/fr/livres/${livre.slug}#book`);
    expect(html).not.toContain("HowTo");
  });

  it("jaquette : dimensions réelles, prioritaire, jamais différée", () => {
    expect(html).toContain(`width="${livre.jackets.product.width}"`);
    expect(html).toContain(`height="${livre.jackets.product.height}"`);
    expect(html).toMatch(/fetchpriority="high"/i);
    expect(html).not.toContain('loading="lazy"');
  });

  it("pas en vente : aucun bouton d'achat, la phrase vraie ; en vente : lien Amazon nofollow", () => {
    if (estPublie(livre)) {
      expect(html).toContain('rel="nofollow noopener"');
    } else {
      expect(html).not.toMatch(/amazon/i);
      expect(texte).toContain("Cet ouvrage n'est pas encore en vente.");
      expect(html).toContain('href="#extrait"');
      expect(html).toContain('id="extrait"');
    }
  });

  it("aucun mot interdit", () => {
    expect(texte).not.toMatch(
      /Diagnostic IA|garanti|offert|Qualiopi|certifi|AXION IA SAS|générée par IA|Grenoble|€/i,
    );
  });
});

describe("fiche d'un livre en vente", () => {
  it("le bouton principal devient le lien d'achat, sans la phrase « pas encore en vente »", () => {
    const base = LIVRES[0] as Livre;
    const enVente: Livre = {
      ...base,
      publication: { ...base.publication, amazonUrl: "https://www.amazon.fr/dp/EXEMPLE" },
    };
    const html = renderToStaticMarkup(<CorpsFicheLivre2027 livre={enVente} />);
    expect(html).toContain('href="https://www.amazon.fr/dp/EXEMPLE"');
    expect(html).toContain('rel="nofollow noopener"');
    expect(html).not.toContain("pas encore en vente");
    expect(html).toContain('"@type":"Offer"');
  });
});

describe("feuille livre-fiche.css", () => {
  const css = readFileSync(resolve(process.cwd(), "public/refonte/pages/livre-fiche.css"), "utf8");
  it("aucun hex, aucun rgb : jetons seulement", () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/rgba?\(|hsla?\(/);
  });
});
