import { describe, expect, it } from "vitest";
import {
  decouperAvantTitre,
  ECART_MIN_SYSTEME_PX,
  hauteurEstimee,
  placerEncarts,
} from "@/lib/partenaires/placement";

const para = (mots: number) =>
  `<p>${Array.from({ length: mots }, (_, i) => `mot${i % 90}`).join(" ")}</p>`;
const section = (k: number, mots: number) => `<h2>Titre ${k}</h2>${para(mots)}`;
const article = (sections: number, mots: number, intro = 60) =>
  para(intro) + Array.from({ length: sections }, (_, k) => section(k + 1, mots)).join("");

describe("decouperAvantTitre", () => {
  it('0 titre : [html, ""]', () => {
    expect(decouperAvantTitre("<p>a</p>", 1)).toEqual(["<p>a</p>", ""]);
  });
  it("2 titres : coupe avant le 2e ; le 3e n’existe pas", () => {
    const h = article(2, 20);
    const [a, b] = decouperAvantTitre(h, 2);
    expect(a + b).toBe(h);
    expect(b.startsWith("<h2>Titre 2</h2>")).toBe(true);
    expect(decouperAvantTitre(h, 3)).toEqual([h, ""]);
  });
  it("5 titres : coupe avant le 5e", () => {
    const [, b] = decouperAvantTitre(article(5, 20), 5);
    expect(b.startsWith("<h2>Titre 5</h2>")).toBe(true);
  });
  it("ignore les h2 dans pre, code, details et table", () => {
    const h = `<h2>A</h2><pre><h2>faux</h2></pre><details><h2>faux</h2></details><table><tr><td><h2>faux</h2></td></tr></table><h2>B</h2><p>x</p>`;
    const [a, b] = decouperAvantTitre(h, 2);
    expect(b).toBe("<h2>B</h2><p>x</p>");
    expect(a + b).toBe(h);
    expect(decouperAvantTitre(h, 3)).toEqual([h, ""]);
  });
  it("coupe avant une <section> qui ouvre sur son titre, jamais au milieu d’un bloc", () => {
    const h = `<section><h2>A</h2><p>a</p></section><section><h2>B</h2><p>b</p></section><div><h2>C</h2></div>`;
    const [a, b] = decouperAvantTitre(h, 2);
    expect(b.startsWith("<section><h2>B</h2>")).toBe(true);
    expect(decouperAvantTitre(h, 3)).toEqual([h, ""]);
    expect(a + b).toBe(h);
  });
});

describe("hauteurEstimee", () => {
  it("texte, lignes de tableau, figures et puces", () => {
    expect(hauteurEstimee("<p>" + "a".repeat(2300) + "</p>")).toBeGreaterThanOrEqual(900);
    expect(
      hauteurEstimee("<table><tr><td>a</td></tr><tr><td>b</td></tr></table>"),
    ).toBeGreaterThanOrEqual(120);
    expect(hauteurEstimee('<figure><img src="x" alt=""></figure>')).toBeGreaterThanOrEqual(400);
    expect(hauteurEstimee("<ul><li>a</li><li>b</li></ul>")).toBeGreaterThanOrEqual(60);
  });
});

describe("placerEncarts", () => {
  it("l’assemblage des segments redonne le HTML à l’octet", () => {
    const h = article(5, 200) + "<pre><h2>x</h2></pre>";
    const r = placerEncarts({ html: h, gabarit: "analyse" });
    expect(r.segments.join("")).toBe(h);
  });
  it("0 et 2 titres : Finom après l’introduction (0)", () => {
    expect(placerEncarts({ html: para(300), gabarit: "analyse" }).finomApres).toBe(0);
    expect(placerEncarts({ html: article(2, 200), gabarit: "analyse" }).finomApres).toBe(0);
  });
  it("5 titres : Finom après la 2e section", () => {
    const r = placerEncarts({ html: article(5, 200), gabarit: "analyse" });
    expect(r.finomApres).toBe(2);
    expect(r.finCible).toBe(false);
  });
  it("texte vide : pas d’encart de corps, la carte de fin porte l’ancre", () => {
    const r = placerEncarts({ html: "", gabarit: "analyse" });
    expect(r.finomApres).toBeNull();
    expect(r.finCible).toBe(true);
  });
  it("sélection et comparatif : jamais Systeme.io, même sur un très long article", () => {
    const h = article(6, 500);
    expect(placerEncarts({ html: h, gabarit: "selection" }).systemeApres).toBeNull();
    expect(placerEncarts({ html: h, gabarit: "comparatif" }).systemeApres).toBeNull();
    expect(
      placerEncarts({ html: h, gabarit: "analyse", systemeInterdit: true }).systemeApres,
    ).toBeNull();
  });
  it("article d’environ 600 mots : Systeme.io retiré", () => {
    expect(placerEncarts({ html: article(5, 110), gabarit: "analyse" }).systemeApres).toBeNull();
  });
  it("article de 2 500 mots : Systeme.io posé, une section d’écart avec Finom, 900 px avant la fin", () => {
    const r = placerEncarts({ html: article(5, 480), gabarit: "analyse" });
    expect(r.finomApres).toBe(2);
    expect(r.systemeApres).not.toBeNull();
    expect(Math.abs(r.systemeApres! - r.finomApres!)).toBeGreaterThanOrEqual(2);
    const apres = r.segments.slice(r.systemeApres! + 1).join("");
    expect(hauteurEstimee(apres)).toBeGreaterThanOrEqual(ECART_MIN_SYSTEME_PX);
  });
  it("point imposé : l’emporte sur la 2e section et reste dans les bornes", () => {
    const h = article(5, 200);
    expect(placerEncarts({ html: h, gabarit: "faq", pointImpose: 4 }).finomApres).toBe(4);
    expect(placerEncarts({ html: h, gabarit: "faq", pointImpose: 99 }).finomApres).toBe(5);
  });
});
