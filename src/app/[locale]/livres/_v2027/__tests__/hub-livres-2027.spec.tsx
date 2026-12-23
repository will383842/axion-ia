// Hub des livres v2027 : même h1, même réponse directe, liens vers chaque fiche, JSON-LD, aucun mot interdit,
// feuille de page sans couleur en dur.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { LIVRES } from "@/content/livres";

import { CorpsHubLivres2027 } from "../Corps";
import { REPONSE_HUB } from "../contenu-2027";
import { jsonLdHubLivres2027 } from "../jsonld-2027";

const html = renderToStaticMarkup(<CorpsHubLivres2027 />);
const texte = html
  .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, " ")
  .replace(/<[^>]*>/g, " ")
  .replace(/&#x27;/g, "'")
  .replace(/&nbsp;/g, " ")
  .replace(/\s+/g, " ");

describe("/fr/livres v2027", () => {
  it("marqueur de bascule et clé de page", () => {
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain('data-page="livres"');
  });

  it("un seul h1, mot pour mot celui de la page actuelle", () => {
    expect(html.match(/<h1/g)).toHaveLength(1);
    const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1]?.replace(/<[^>]*>/g, "");
    expect(h1).toBe("Livres sur l’IA pour dirigeants");
  });

  it("la réponse directe reste visible, marquée data-en-bref", () => {
    expect(html).toContain("data-en-bref");
    expect(texte).toContain(REPONSE_HUB);
    // Publics de l'ancienne page : aucun n'est perdu.
    expect(REPONSE_HUB).toMatch(/entreprises, d’associations et de collectivités/);
  });

  it("chaque livre est lié à sa fiche, avec son titre et sa jaquette aux dimensions réelles", () => {
    for (const livre of LIVRES) {
      expect(html).toContain(`href="/fr/livres/${livre.slug}"`);
      expect(texte).toContain(livre.title);
      expect(html).toContain(`width="${livre.jackets.card.width}"`);
      expect(html).toContain(`height="${livre.jackets.card.height}"`);
    }
    // La jaquette du premier écran est l'élément LCP : prioritaire, jamais en chargement différé.
    expect(html).toMatch(/fetchPriority="high"|fetchpriority="high"/);
  });

  it("JSON-LD : fil d'Ariane, CollectionPage et ItemList des fiches", () => {
    expect(html).toContain("BreadcrumbList");
    const types = jsonLdHubLivres2027().map((n) => n["@type"]);
    expect(types).toEqual(["CollectionPage", "ItemList"]);
    expect(html).toContain("CollectionPage");
    expect(html).not.toContain("HowTo");
  });

  it("aucun mot interdit, aucun prix, aucune promesse de date", () => {
    expect(texte).not.toMatch(
      /Diagnostic IA|garanti|offert|Qualiopi|certifi|AXION IA SAS|générée par IA|Grenoble|€|bientôt/i,
    );
    expect(texte.replace(/Axion-IA\.com/g, "")).not.toMatch(/Axion-IA/);
  });
});

describe("feuille livres.css", () => {
  const css = readFileSync(resolve(process.cwd(), "public/refonte/pages/livres.css"), "utf8");
  it("aucun hex, aucun rgb : jetons seulement ; tout sous .p27", () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/rgba?\(|hsla?\(/);
    // Tout sélecteur de classe (ligne qui commence par un point, hors déclarations indentées) part de `.p27`.
    const selecteurs = css.split("\n").filter((l) => /^\s*\./.test(l));
    expect(selecteurs.length).toBeGreaterThan(20);
    for (const l of selecteurs) expect(l.trim().startsWith(".p27 ")).toBe(true);
  });
});
