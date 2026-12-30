import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GABARITS_2027 } from "@/app/[locale]/blog/_v2027/gabarits";
import { preparerComparatif2027 } from "@/app/[locale]/blog/_v2027/gabarits/comparatif";
import type { BlocCorps2027 } from "@/app/[locale]/blog/_v2027/gabarits/types";

const entree = (html: string, titre = "Chatbot ou messagerie : lequel choisir ?") => ({
  html,
  titre,
  categorySlug: null,
  villeNom: null,
  pageUrl: "https://axion-ia.com/fr/blog/x",
});
const mots = (n: number) => Array.from({ length: n }, (_, i) => `mot${String(i)}`).join(" ");
const TABLEAU =
  '<div class="table-scroll"><table><thead><tr><th>Critère</th><th>A</th><th>B</th></tr></thead>' +
  "<tbody><tr><th>Réponse</th><td>Oui</td><td>Partiel</td></tr>" +
  "<tr><th>Relecture</th><td>Non</td><td>Oui.</td></tr></tbody></table></div>";
const HTML =
  `<p>${mots(45)}</p>` +
  '<h2 id="a">Le contexte</h2><p>Texte contexte.</p>' +
  TABLEAU +
  '<h2 id="q">Quand choisir l’un ou l’autre</h2><ul><li>Plutôt A</li></ul>' +
  '<h2 id="s">Pour finir</h2><p>Fin.</p>';

const rendu = (blocs: ReadonlyArray<BlocCorps2027>) =>
  blocs.map((b) => (b.type === "html" ? b.html : renderToStaticMarkup(b.noeud))).join("");

describe("gabarit comparatif v2027", () => {
  const s = preparerComparatif2027(entree(HTML));
  const tout = rendu(s.blocs);

  it("est branché, avec sa feuille et sans encart partenaire dans le corps", () => {
    expect(GABARITS_2027.comparatif).toBe(preparerComparatif2027);
    expect(s.feuille).toBe("blog-gabarit-comparatif");
    expect(s.systemeInterdit).toBe(true);
  });

  it("garde tout le texte d'entrée, sans H1", () => {
    for (const t of [
      "Le contexte",
      "Texte contexte.",
      "Plutôt A",
      "Pour finir",
      "Fin.",
      "Relecture",
    ])
      expect(tout).toContain(t);
    expect(tout).not.toMatch(/<h1\b/i);
    expect(rendu(preparerComparatif2027(entree("<h1>Titre</h1><p>x</p>")).blocs)).not.toMatch(
      /<h1\b/i,
    );
  });

  it("duel A / ou / B tiré du titre", () => {
    expect(tout).toContain("<span>Chatbot</span>");
    expect(tout).toContain("<span>messagerie</span>");
    expect(tout).toMatch(/>ou<\/p>/);
  });

  it("vrai tableau avec légende, une seule fois, Oui / Non / Partiel en texte", () => {
    expect(tout.match(/<table/g)).toHaveLength(1);
    expect(tout).toMatch(/<table[^>]*><caption[^>]*>Comparaison : /);
    expect(tout).toContain('<td class="cellule cellule--oui">Oui</td>');
    expect(tout).toContain('<td class="cellule cellule--non">Non</td>');
    expect(tout).toContain('<td class="cellule cellule--partiel">Partiel</td>');
    expect(tout).toContain("Oui.");
  });

  it("garde la légende de l'article", () => {
    const t = TABLEAU.replace("<table>", "<table><caption>Ma légende</caption>");
    const r = rendu(preparerComparatif2027(entree(t)).blocs);
    expect(r).toContain("Ma légende");
    expect(r).not.toContain("Comparaison :");
  });

  it("légende dont la balise a disparu : remise en <caption>, jamais deux légendes", () => {
    const t = TABLEAU.replace("<table>", "<table>Ma légende nue");
    const r = rendu(preparerComparatif2027(entree(t)).blocs);
    expect(r).toContain("<caption>Ma légende nue</caption>");
    expect(r.match(/<caption/g)).toHaveLength(1);
    expect(r).not.toContain("Comparaison :");
  });

  it("feuille commune : 3 colonnes au plus tiennent au téléphone, ombre au-delà", () => {
    const css = readFileSync(
      resolve(__dirname, "../../../public/refonte/pages/blog-gabarits-commun.css"),
      "utf8",
    );
    const tel = css.slice(css.indexOf("@media (max-width: 767px)"));
    expect(tel).toMatch(
      /table:not\(:has\(tr > :nth-child\(4\)\)\) \{\s*min-width: 0;\s*table-layout: fixed;/,
    );
    expect(tel).toMatch(/:has\(tr > :nth-child\(4\)\) \{\s*background:/);
  });

  it("ItemList de deux éléments", () => {
    expect(s.jsonLdEnPlus).toHaveLength(1);
    const l = s.jsonLdEnPlus[0] as { "@type": string; numberOfItems: number };
    expect(l["@type"]).toBe("ItemList");
    expect(l.numberOfItems).toBe(2);
  });

  it("sans duel ni tableau : aucun ItemList, texte intact", () => {
    const r = preparerComparatif2027(entree("<p>Seul.</p>", "Un titre simple"));
    expect(r.jsonLdEnPlus).toEqual([]);
    expect(rendu(r.blocs)).toBe("<p>Seul.</p>");
    expect(r.pointEncart).toBeUndefined();
  });

  it("l'encart vient après « Quand choisir », jamais dans le tableau", () => {
    const i = s.pointEncart ?? -1;
    expect(i).toBeGreaterThan(0);
    const avant = rendu(s.blocs.slice(0, i));
    const apres = rendu(s.blocs.slice(i));
    expect(avant).toContain("Plutôt A");
    expect(avant).toContain("</table>");
    expect(apres).toContain("Pour finir");
    expect(apres).not.toContain("Plutôt A");
  });

  it("[data-en-bref] compte de 40 à 60 mots", () => {
    const m = /<p data-en-bref[^>]*>([\s\S]*?)<\/p>/.exec(tout);
    expect(m).not.toBeNull();
    const n = (m?.[1] ?? "").trim().split(/\s+/).length;
    expect(n).toBeGreaterThanOrEqual(40);
    expect(n).toBeLessThanOrEqual(60);
  });

  it("n'invente aucune section Sources", () => {
    expect(tout).not.toMatch(/Sources/);
  });

  it("un titre laissé seul par le tableau remonté part avec lui, ancre comprise", () => {
    const r = rendu(
      preparerComparatif2027(
        entree(
          `<h2 id="a">Contexte</h2><p>x</p><h2 id="t">Le tableau</h2>${TABLEAU}<h2 id="b">Fin</h2><p>y</p>`,
        ),
      ).blocs,
    );
    expect(r.match(/Le tableau/g)).toHaveLength(1);
    expect(r.indexOf('id="t"')).toBeLessThan(r.indexOf("<table"));
    expect(r).not.toContain("Tableau récapitulatif");
  });

  it("article qui ne compare rien : tableau à sa place, aucune phrase « pour les deux »", () => {
    const s = preparerComparatif2027(
      entree(
        `<h2 id="a">Six blocs</h2><p>Les voici.</p>${TABLEAU}<p>Suite.</p>`,
        "Budget IA en une page",
      ),
    );
    const r = rendu(s.blocs);
    expect(r).not.toContain("Mêmes critères pour les deux");
    expect(r.indexOf("Les voici.")).toBeLessThan(r.indexOf("<table"));
    expect(r.indexOf("<table")).toBeLessThan(r.indexOf("Suite."));
    expect(r).toContain('class="cmp-tab"');
    expect((r.match(/<div/g) ?? []).length).toBe((r.match(/<\/div>/g) ?? []).length);
  });
});
