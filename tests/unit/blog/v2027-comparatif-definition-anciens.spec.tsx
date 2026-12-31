/** Anciens formats de comparatif et de définition : la donnée présente est reconnue, rien n'est perdu. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { preparerComparatif2027 } from "@/app/[locale]/blog/_v2027/gabarits/comparatif";
import { preparerDefinition2027 } from "@/app/[locale]/blog/_v2027/gabarits/definition";
import type { SortieGabarit2027 } from "@/app/[locale]/blog/_v2027/gabarits/types";
import { morceauxPerdus } from "./_sans-perte";

const entree = (titre: string, html: string) => ({
  html,
  titre,
  categorySlug: null,
  villeNom: null,
  pageUrl: "https://axion-ia.com/fr/blog/x",
});
const rendre = (s: SortieGabarit2027) =>
  s.blocs.map((b) => (b.type === "html" ? b.html : renderToStaticMarkup(<>{b.noeud}</>))).join("");

const TABLE =
  "<table><thead><tr><th>Critère</th><th>Au m²</th><th>À l’heure</th></tr></thead>" +
  "<tbody><tr><td>Lecture</td><td>Simple</td><td>Détaillée</td></tr></tbody></table>";
const CORPS = `<p>Intro.</p><h2 id="a">Ce qu’il faut peser</h2><p>Texte.</p>${TABLE}<p>Fin.</p>`;

describe("comparatif : un choix posé par le titre", () => {
  it.each([
    "Faut-il fixer le prix du nettoyage au m² ou à l'heure ?",
    "Pour sa veille, un dirigeant doit-il passer de Google à Perplexity ?",
    "Assistants personnalisés : lequel pour partager un savoir-faire ?",
  ])("« %s » : pastille, tableau à sa place, sans camps inventés", (titre) => {
    const s = preparerComparatif2027(entree(titre, CORPS));
    expect(s.sansPastille).toBe(false);
    const h = rendre(s);
    expect(h).not.toContain('class="cmp-synthese"');
    expect(h.indexOf("Texte.")).toBeLessThan(h.indexOf("<table"));
    expect(h.indexOf("<table")).toBeLessThan(h.indexOf("Fin."));
    expect(h).not.toContain('class="cmp-duel"');
    expect(morceauxPerdus(CORPS, h)).toEqual([]);
  });

  it("un intertitre « Quand choisir » suffit", () => {
    const s = preparerComparatif2027(
      entree("Le nettoyage de bureaux", `${CORPS}<h2 id="q">Quand choisir le m²</h2><p>x</p>`),
    );
    expect(s.sansPastille).toBe(false);
  });

  it("sans tableau : aucune synthèse ; sans choix : ni pastille ni tableau déplacé", () => {
    const sans = preparerComparatif2027(entree("Répondeur ou réservation ?", "<p>a</p>"));
    expect(rendre(sans)).not.toContain("cmp-synthese");
    const rien = preparerComparatif2027(entree("Où sont stockées mes données ?", CORPS));
    expect(rien.sansPastille).toBe(true);
    expect(rendre(rien)).not.toContain("cmp-synthese");
  });

  it("le tableau d'un exemple de calcul reste sous ses hypothèses", () => {
    const html = `<p>Intro.</p><h2>Le calcul</h2><p>Hypothèses de calcul : trois sites.</p>${TABLE}`;
    const s = preparerComparatif2027(entree("Au forfait ou au temps passé, que facturer ?", html));
    expect(rendre(s)).not.toContain("cmp-synthese");
  });
});

describe("définition : sans introduction ni section « Définition »", () => {
  const titre = "Qu'est-ce que le RAG ?";

  it.each([
    [
      "intertitre « Qu’est-ce que »",
      '<h2 id="a">Qu’est-ce que le RAG ?</h2><p data-aeo="answer">Une méthode de recherche.</p><p>Suite.</p>',
    ],
    [
      "première phrase de définition",
      '<h2 id="a">À quoi sert-il ?</h2><p>Le RAG est une méthode qui relit vos documents.</p>',
    ],
  ])("%s : encadré sur place", (_cas, html) => {
    const h = rendre(preparerDefinition2027(entree(titre, html)));
    expect(h).toMatch(/<\/h2><section class="g-def"[^>]*><small id="t-def">Définition<\/small><p/);
    expect(h.split('class="g-def"')).toHaveLength(2);
    expect(morceauxPerdus(html, h)).toEqual([]);
  });

  it("aucune phrase de définition : aucun encadré", () => {
    const html = "<h2>Le contexte</h2><p>Vous cherchez vos documents chaque matin.</p>";
    expect(rendre(preparerDefinition2027(entree(titre, html)))).not.toContain("g-def");
  });
});
