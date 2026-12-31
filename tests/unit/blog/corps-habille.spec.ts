import { describe, expect, it } from "vitest";
import {
  extraireEnBref,
  marquerSectionsCles,
  segmenter,
} from "@/app/[locale]/actualites/_v2027/corps-habille";

const LISTE = "<ul><li>Un</li><li>Deux</li></ul>";
const mots = (h: string) =>
  h
    .replace(/<[^>]*>/g, " ")
    .split(/\s+/)
    .filter(Boolean);

describe("extraireEnBref", () => {
  it("encadré des actualités récentes : sorti entier, sans son libellé", () => {
    const r = extraireEnBref(
      `<p>A.</p><aside class="callout callout-note ax-encadre ax-bref"><p class="callout-label">En bref</p>${LISTE}</aside><p>B.</p>`,
    );
    expect(r).toEqual({ bloc: LISTE, html: "<p>A.</p><p>B.</p>" });
  });

  it("ancien format dans un encadré : jamais d'encart vide laissé derrière", () => {
    const r = extraireEnBref(
      `<aside class="callout"><p><strong>En bref :</strong></p>${LISTE}</aside>`,
    );
    expect(r).toEqual({ bloc: LISTE, html: "" });
  });

  it("ancien format hors encadré : paragraphe ou titre suivi d'une liste", () => {
    for (const intitule of ["<p>En bref</p>", '<h2 id="en-bref">En bref</h2>']) {
      expect(extraireEnBref(`${intitule}${LISTE}<p>Suite.</p>`)).toEqual({
        bloc: LISTE,
        html: "<p>Suite.</p>",
      });
    }
  });

  it("sans « En bref » : rien ne change ; les autres encadrés restent", () => {
    const h = `<aside class="callout callout-info"><p class="callout-label">À noter</p>${LISTE}</aside>`;
    expect(extraireEnBref(h)).toEqual({ bloc: null, html: h });
  });

  it("aucun mot perdu hors l'intitulé", () => {
    const h = `<p>Avant tout.</p><aside class="callout ax-bref"><p class="callout-label">En bref</p>${LISTE}</aside><p>Ensuite.</p>`;
    const r = extraireEnBref(h);
    expect([...mots(r.html), ...mots(r.bloc ?? "")].sort()).toEqual(
      mots(h)
        .filter((m) => m !== "En" && m !== "bref")
        .sort(),
    );
  });
});

describe("marquerSectionsCles", () => {
  const h =
    "<p>Intro.</p><h2>Le contexte</h2><p>a</p>" +
    "<h2><strong>Ce que cela change pour votre organisation</strong></h2><p>b</p>" +
    "<h2>Notre recommandation</h2><p>c</p><h2>Ensuite</h2><p>d</p>";

  it("entoure les deux sections sur place, sans changer l'ordre ni le texte", () => {
    const r = marquerSectionsCles(h);
    expect(r.match(/<section class="ac-cle">/g)).toHaveLength(2);
    expect(r.replace(/<section class="ac-cle">|<\/section>/g, "")).toBe(h);
    expect(r).toContain('<section class="ac-cle"><h2>Notre recommandation</h2><p>c</p></section>');
  });

  it("aucun titre clé : HTML identique", () => {
    const autre = "<p>x</p><h2>Ce que ça coûte</h2><p>y</p>";
    expect(marquerSectionsCles(autre)).toBe(autre);
  });
});

describe("segmenter", () => {
  it("l'introduction est toujours le premier segment ; le bloc « Sources » n'est pas une section", () => {
    const h = '<h2>A</h2><p>a</p><section id="sources"><h2>Sources</h2></section>';
    const s = segmenter(h);
    expect(s[0]).toMatchObject({ html: "", titre: false });
    expect(s.map((x) => x.titre)).toEqual([false, true, false]);
    expect(s.map((x) => x.html).join("")).toBe(h);
  });
});
