import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GABARITS_2027 } from "@/app/[locale]/blog/_v2027/gabarits";
import { preparerSelection2027 } from "@/app/[locale]/blog/_v2027/gabarits/selection";
import type { BlocCorps2027 } from "@/app/[locale]/blog/_v2027/gabarits/types";

const entree = (html: string) => ({
  html,
  titre: "Quatre familles d’outils",
  categorySlug: null,
  villeNom: null,
  pageUrl: "https://axion-ia.com/fr/blog/x",
});
const h2 = (id: string, t: string) => `<h2 id="${id}">${t}</h2><p>texte ${id}</p>`;
const EN_BREF =
  "Quatre familles d’outils couvrent l’essentiel des besoins d’une petite équipe : l’assistant de conversation, l’automatisation, la recherche documentaire et la génération d’images. Chacune convient à un usage précis, avec ses limites. Choisissez-en une, testez-la sur une tâche réelle, puis décidez sans vous presser.";
const TABLEAU =
  "<table><caption>Synthèse</caption><thead><tr><th>Famille</th><th>Usage</th></tr></thead><tbody><tr><td>Assistant</td><td>Rédiger</td></tr></tbody></table>";
const HTML =
  `<h1>Titre du corps</h1><p data-en-bref>${EN_BREF}</p>` +
  h2("a", "L’assistant") +
  h2("b", "L’automatisation") +
  h2("c", "La recherche") +
  `<h2 id="t">Tableau récapitulatif</h2>${TABLEAU}` +
  h2("f", "FAQ");

const texte = (b: BlocCorps2027) =>
  b.type === "html" ? b.html : renderToStaticMarkup(<>{b.noeud}</>);
const tout = (blocs: ReadonlyArray<BlocCorps2027>) => blocs.map(texte).join("");

describe("gabarit v2027 Sélection", () => {
  it("est branché sur la clé selection", () => {
    expect(GABARITS_2027.selection).toBe(preparerSelection2027);
  });

  it("feuille, texte conservé, neutralité, options « n sur N », systemeInterdit", () => {
    const s = preparerSelection2027(entree(HTML));
    const t = tout(s.blocs);
    expect(s.feuille).toBe("blog-gabarit-selection");
    expect(s.systemeInterdit).toBe(true);
    for (const x of ["texte a", "texte b", "texte c", "texte f", "L’assistant", "Assistant"])
      expect(t).toContain(x);
    expect(t).toContain('data-aeo="neutrality"');
    expect(t).toContain('data-sur="sur 3"');
    expect(t).not.toContain("<h1");
    expect(t).not.toContain("use client");
  });

  it("[data-en-bref] garde 40 à 60 mots", () => {
    const t = tout(preparerSelection2027(entree(HTML)).blocs);
    const m = /<p data-en-bref>([^<]*)<\/p>/.exec(t);
    const n = (m?.[1] ?? "").trim().split(/\s+/).length;
    expect(n).toBeGreaterThanOrEqual(40);
    expect(n).toBeLessThanOrEqual(60);
  });

  it("l'encart précède le tableau de synthèse, qui n'est pas dans la liste", () => {
    const s = preparerSelection2027(entree(HTML));
    const i = s.pointEncart;
    expect(i).toBeDefined();
    const avant = tout(s.blocs.slice(0, i));
    const apres = tout(s.blocs.slice(i));
    expect(avant).not.toContain("<table");
    expect(apres).toContain("<table");
    // Le titre d'origine du tableau, et son ancre, partent avec lui.
    expect(apres).toContain('<h2 id="t">Tableau récapitulatif</h2>');
    expect(avant).not.toContain("Tableau récapitulatif");
    expect(tout(s.blocs).match(/<table/g)).toHaveLength(1);
  });

  it("la phrase d'introduction du tableau n'est pas perdue ; sans titre d'origine, titre de repli", () => {
    const options = h2("a", "A") + h2("b", "B");
    const avec = tout(
      preparerSelection2027(
        entree(`${options}<h2 id="t">Tableau comparatif</h2><p>Les mêmes critères.</p>${TABLEAU}`),
      ).blocs,
    );
    expect(avec).toContain("Les mêmes critères.");
    const sans = tout(preparerSelection2027(entree(options + TABLEAU)).blocs);
    expect(sans).toContain('<h2 id="tableau-de-synthese">Tableau de synthèse</h2>');
  });

  it("ItemList des options visibles", () => {
    const [liste] = preparerSelection2027(entree(HTML)).jsonLdEnPlus as Record<string, unknown>[];
    expect(liste?.["@type"]).toBe("ItemList");
    expect(liste?.numberOfItems).toBe(3);
  });

  it("sans tableau : pas de pointEncart ; sous 2 options : ni liste ni compteur", () => {
    const s = preparerSelection2027(entree(h2("a", "Seule")));
    expect(s.pointEncart).toBe(s.blocs.length);
    expect(s.jsonLdEnPlus).toEqual([]);
    expect(tout(s.blocs)).not.toContain("data-option");
  });

  it("phrase de neutralité de la maquette, même si le corps cite Axion-IA.com", () => {
    const t = tout(preparerSelection2027(entree(h2("a", "Axion-IA.com") + h2("b", "Autre"))).blocs);
    expect(t).toContain("Nous décrivons des familles d’outils et nous ne notons aucun produit.");
    expect(t).toContain("Aucune offre d’Axion-IA.com n’est classée dans cette liste.");
    expect(t).not.toContain("financée par aucun éditeur");
  });

  it("pas de seconde phrase de neutralité si le corps porte déjà la sienne", () => {
    const t = tout(
      preparerSelection2027(
        entree('<p data-aeo="neutrality">Déjà dite.</p>' + h2("a", "A") + h2("b", "B")),
      ).blocs,
    );
    expect(t.match(/data-aeo="neutrality"/g)).toHaveLength(1);
  });

  it("sans tableau de synthèse : l’encart vient après TOUTES les options, jamais entre deux", () => {
    const s = preparerSelection2027(entree(h2("a", "A") + h2("b", "B") + h2("c", "C")));
    expect(s.pointEncart).toBe(s.blocs.length);
  });
});
