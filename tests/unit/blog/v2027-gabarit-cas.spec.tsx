import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GABARITS_2027 } from "@/app/[locale]/blog/_v2027/gabarits";
import { preparerCas2027 } from "@/app/[locale]/blog/_v2027/gabarits/cas";
import { compterMots } from "@/lib/blog/analyse";
import { analyserArticleCas, TYPE_CAS } from "@/server/content-gen/quality/controle-cas";

const entree = (html: string, villeNom: string | null = null) => ({
  html,
  titre: "Trier le courrier d’une entreprise de services avec l’IA",
  categorySlug: null,
  villeNom,
  pageUrl: "https://axion-ia.com/fr/blog/x",
});
const REPONSE =
  "Un cas local raconte une démarche menée dans une petite structure, étape par étape : le besoin de départ, la façon dont l’équipe a essayé un tri assisté par une intelligence artificielle, puis ce qu’elle en a retenu pour la suite, sans résultat chiffré ni client cité.";
const CORPS =
  `<p data-en-bref>${REPONSE}</p><h1>Titre du corps</h1>` +
  '<h2 id="demarche">La démarche en trois temps</h2>' +
  "<ol><li><b>Avant</b> Le courrier se trie à la main.</li><li><b>Pendant</b> On essaie un tri.</li><li><b>Après</b> Un tri relu par une personne.</li></ol>" +
  '<h2 id="appris">Ce que l’équipe a appris</h2><ul><li>Commencer petit.</li><li>Garder une relecture.</li></ul>' +
  '<h2 id="sources">Sources</h2><ol><li><a href="https://example.org/doc">Doc</a>, 10 décembre 2026</li></ol>';

const html = (s: ReturnType<typeof preparerCas2027>) =>
  s.blocs.map((b) => (b.type === "html" ? b.html : "")).join("");

describe("gabarit Cas v2027", () => {
  it("la ligne cas est branchée sur le gabarit Cas", () => {
    expect(GABARITS_2027.cas).toBe(preparerCas2027);
  });

  it("feuille, fiche Contexte, texte conservé, aucun H1", () => {
    const s = preparerCas2027(entree(CORPS, "Grenoble"));
    const h = html(s);
    expect(s.feuille).toBe("blog-gabarit-cas");
    expect(h).not.toMatch(/<h1\b/i);
    expect(h).toContain('class="g-ctx"');
    expect(h).toContain("Partout en France");
    expect(h).toContain("<dd>Grenoble</dd>");
    for (const t of ["Titre du corps", "Le courrier se trie", "Commencer petit", "Doc"])
      expect(h).toContain(t);
    expect(h.indexOf("data-en-bref")).toBeLessThan(h.indexOf("g-ctx"));
  });

  it("frise et « Ce que l’équipe a appris » seulement si le HTML les contient", () => {
    const avec = html(preparerCas2027(entree(CORPS)));
    expect(avec).toContain('class="g-frise"');
    expect(avec).toContain('class="g-coches"');
    const sans = html(preparerCas2027(entree("<p>Texte.</p><h2>Autre</h2><ol><li>un</li></ol>")));
    expect(sans).not.toContain("g-frise");
    expect(sans).not.toContain("g-coches");
    expect(sans).not.toContain("Ce que l’équipe a appris");
  });

  it("[data-en-bref] garde de 40 à 60 mots", () => {
    const m = html(preparerCas2027(entree(CORPS))).match(/<p data-en-bref>([\s\S]*?)<\/p>/);
    const n = compterMots(m?.[1] ?? "");
    expect(n).toBeGreaterThanOrEqual(40);
    expect(n).toBeLessThanOrEqual(60);
  });

  it("villeNom renseignée : Place en contentLocation ; vide : aucun contentLocation ni Lieu", () => {
    const avec = preparerCas2027(entree(CORPS, "Grenoble"));
    expect(avec.jsonLdEnPlus).toHaveLength(1);
    expect(avec.jsonLdEnPlus[0]?.["contentLocation"]).toEqual({
      "@type": "Place",
      name: "Grenoble",
    });
    for (const v of [null, "", "   "]) {
      const s = preparerCas2027(entree(CORPS, v));
      expect(JSON.stringify(s.jsonLdEnPlus)).not.toContain("contentLocation");
      expect(s.jsonLdEnPlus).toEqual([]);
      expect(html(s)).not.toContain("<dt>Lieu</dt>");
      expect(html(s)).not.toMatch(/\[Ville|à renseigner/);
    }
  });

  it("aucun avis, témoignage ni phrase de méthode ajoutés, même sur un article sans problème", () => {
    // Quatre sources citées et plus de 1 500 mots : le contrôle des cas ne relève rien.
    const sources = [1, 2, 3, 4]
      .map((n) => `<a href="https://exemple${n}.test/doc">Source ${n}</a>`)
      .join(" ");
    const propre = `<p>${sources} ${"mot ".repeat(1600)}</p>`;
    expect(analyserArticleCas(propre, TYPE_CAS).problemes).toEqual([]);
    for (const corps of [CORPS, propre]) {
      const h = html(preparerCas2027(entree(corps)));
      expect(h).not.toMatch(/témoignage|avis client|« /i);
      expect(h).not.toContain("g-note");
      expect(h).not.toContain("Aucun client n’est cité");
    }
  });

  it("feuille sous 4 Ko, jetons, sans use client", () => {
    const css = readFileSync("public/refonte/pages/blog-gabarit-cas.css", "utf8");
    expect(Buffer.byteLength(css)).toBeLessThan(4096);
    expect(css).not.toMatch(/@import|url\(/);
    const src = readFileSync("src/app/[locale]/blog/_v2027/gabarits/cas.tsx", "utf8");
    expect(src).not.toContain("use client");
    expect(src).not.toContain("components/article-v2");
  });
});
