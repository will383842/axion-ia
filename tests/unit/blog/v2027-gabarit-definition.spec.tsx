import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GABARITS_2027 } from "@/app/[locale]/blog/_v2027/gabarits";
import { preparerDefinition2027 } from "@/app/[locale]/blog/_v2027/gabarits/definition";
import { compterMots } from "@/lib/blog/analyse";

const entree = (html: string) => ({
  html,
  titre: "Qu’est-ce qu’un prompt ?",
  categorySlug: null,
  villeNom: null,
  pageUrl: "https://axion-ia.com/fr/blog/x",
});
const REPONSE =
  "Un prompt est la consigne écrite que l’on donne à une intelligence artificielle générative pour obtenir un résultat précis : un texte, une image, un tableau ou une analyse. Plus la consigne indique le contexte, le ton et la longueur attendus, plus la réponse obtenue est utile et directement exploitable.";
const sortie = (html: string) => preparerDefinition2027(entree(html));
const tout = (html: string) =>
  sortie(html)
    .blocs.map((b) => (b.type === "html" ? b.html : ""))
    .join("");

const CORPS =
  `<p data-en-bref>${REPONSE}</p>` +
  "<h1>Titre du corps</h1><p>Suite.</p>" +
  '<h2 id="exemple">Un exemple concret</h2><p>Précisez qui écrit et à qui.</p>' +
  '<h2 id="confusion">À ne pas confondre avec</h2><ul><li><b>Un modèle</b> est l’IA.</li></ul>' +
  '<h2 id="liés">Termes liés</h2><ul><li>Hallucination</li><li>Mot inconnu du glossaire</li><li>IA générative</li></ul>' +
  '<h2 id="sources">Sources</h2><ol><li><a href="https://example.org/doc">Doc</a>, 10 décembre 2026</li></ol>';

describe("gabarit Définition v2027", () => {
  it("la ligne definition n’est plus celle de l’Analyse", () => {
    expect(GABARITS_2027.definition).toBe(preparerDefinition2027);
  });

  it("feuille, définition en tête, aucun H1, texte conservé", () => {
    const s = sortie(CORPS);
    const h = tout(CORPS);
    expect(s.feuille).toBe("blog-gabarit-definition");
    expect(h.startsWith('<section class="g-def"')).toBe(true);
    expect(h).not.toMatch(/<h1\b/i);
    for (const t of [
      "Titre du corps",
      "Un exemple concret",
      "Précisez qui écrit",
      "Un modèle",
      "Doc",
    ])
      expect(h).toContain(t);
    expect(h).toContain('class="g-conf"');
  });

  it("[data-en-bref] garde de 40 à 60 mots", () => {
    const m = tout(CORPS).match(/<p data-en-bref>([\s\S]*?)<\/p>/);
    const n = compterMots(m?.[1] ?? "");
    expect(n).toBeGreaterThanOrEqual(40);
    expect(n).toBeLessThanOrEqual(60);
  });

  it("Termes liés : les termes du glossaire en liens, les autres restent en texte", () => {
    const h = tout(CORPS);
    expect(h).toContain('href="/fr/glossaire/hallucination"');
    expect(h).toContain('href="/fr/glossaire/ia-generative"');
    expect(h).toContain("</nav><ul><li>Mot inconnu du glossaire</li></ul>");
    expect(h.match(/Hallucination/g)).toHaveLength(1);
  });

  it("aucun terme au glossaire : la section reste telle quelle, sans pastille", () => {
    const h = tout('<p>Def.</p><h2 id="l">Termes liés</h2><ul><li>Inconnu</li></ul>');
    expect(h).toContain('<h2 id="l">Termes liés</h2><ul><li>Inconnu</li></ul>');
    expect(h).not.toContain("g-lies");
  });

  it("DefinedTerm relié au jeu de termes du glossaire", () => {
    const { jsonLdEnPlus } = sortie(CORPS);
    expect(jsonLdEnPlus).toHaveLength(2);
    for (const n of jsonLdEnPlus) {
      expect(n["@type"]).toBe("DefinedTerm");
      expect(n["inDefinedTermSet"]).toEqual({
        "@id": "https://axion-ia.com/fr/glossaire#glossaire",
      });
      expect(n).not.toHaveProperty("description");
    }
    expect(sortie("<p>Seul.</p>").jsonLdEnPlus).toEqual([]);
  });

  it("sansSommaire sous 4 entrées seulement", () => {
    expect(sortie(`<p>Def.</p><h2 id="a">A</h2><p>t</p>`).sansSommaire).toBe(true);
    expect(sortie(CORPS).sansSommaire).toBeUndefined();
    const cinq = ["a", "b", "c", "d"].map((i) => `<h2 id="${i}">Titre ${i}</h2><p>t</p>`).join("");
    expect(sortie(`<p>Def.</p>${cinq}`).sansSommaire).toBeUndefined();
  });

  it("corps sans paragraphe d’ouverture : la définition de la section remonte", () => {
    const h = tout(
      '<h2 id="d">Définition</h2><p>Le mot, en une phrase.</p><h2 id="e">Suite</h2><p>x</p>',
    );
    expect(h.startsWith('<section class="g-def"')).toBe(true);
    expect(h).toContain("Le mot, en une phrase.");
    expect(h).toContain("Suite");
  });

  it("pas de use client, pas d’import de article-v2, feuille sous 4 Ko", () => {
    const src = readFileSync("src/app/[locale]/blog/_v2027/gabarits/definition.tsx", "utf8");
    expect(src).not.toContain("use client");
    expect(src).not.toContain("article-v2");
    expect(readFileSync("public/refonte/pages/blog-gabarit-definition.css").length).toBeLessThan(
      4096,
    );
  });

  it("pageUrl relatif : aucune exception", () => {
    const s = preparerDefinition2027({ ...entree(CORPS), pageUrl: "/fr/blog/x" });
    expect(s.jsonLdEnPlus).toHaveLength(2);
  });

  it("Termes liés sans terme connu : rien n’est retiré", () => {
    const h = tout(
      '<p>Def.</p><h2 id="l">Termes liés</h2><p>Voyez aussi nos guides.</p><ul><li>Inconnu</li></ul>',
    );
    expect(h).toContain("Voyez aussi nos guides.");
    expect(h).toContain("Inconnu");
  });
});
