import { describe, expect, it } from "vitest";
import {
  decouperAvantTitre,
  ECART_MIN_SYSTEME_PX,
  hauteurEstimee,
  placerEncarts,
  placerEncartsActualite,
} from "@/lib/partenaires/placement";
import { placesAction, segmenter } from "@/app/[locale]/actualites/_v2027/corps-habille";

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

describe("pointsDeCoupe, HTML tolérant", () => {
  it("un <p> ou un <li> non fermé ne masque pas le <h2> suivant", () => {
    const h = `<p>intro<p>suite<h2>A</h2><ul><li>un<li>deux</ul><h2>B</h2><p>fin`;
    const [a, b] = decouperAvantTitre(h, 2);
    expect(b.startsWith("<h2>B</h2>")).toBe(true);
    expect(a + b).toBe(h);
    expect(decouperAvantTitre(h, 1)[1].startsWith("<h2>A</h2>")).toBe(true);
  });
  it("un « > » dans un attribut ne ferme pas la balise", () => {
    const h = `<p data-x="a > b">x</p><h2 title="1 > 0">A</h2><div title="<h2>faux</h2>">y</div><h2>B</h2>`;
    const [a, b] = decouperAvantTitre(h, 2);
    expect(b).toBe("<h2>B</h2>");
    expect(a + b).toBe(h);
    expect(decouperAvantTitre(h, 3)).toEqual([h, ""]);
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
    expect(
      placerEncarts({ html: para(500), gabarit: "analyse", systemeInterdit: true }).finomApres,
    ).toBe(0);
    expect(
      placerEncarts({ html: article(2, 300), gabarit: "analyse", systemeInterdit: true })
        .finomApres,
    ).toBe(0);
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
  it("article d’environ 600 mots : aucune place ne tient 900 px avec Finom, l’encart du milieu est retiré", () => {
    const r = placerEncarts({ html: article(5, 110), gabarit: "analyse" });
    expect(r.systemeApres).toBe(0);
    expect(r.finomApres).toBeNull();
    expect(r.finCible).toBe(true);
  });
  it("article de 2 500 mots : Systeme.io juste après « L’essentiel » (i = 0), 900 px jusqu’à Finom et jusqu’à la fin", () => {
    const r = placerEncarts({ html: article(5, 480), gabarit: "analyse" });
    expect(r.finomApres).toBe(2);
    expect(r.systemeApres).toBe(0);
    const entre = r.segments.slice(r.systemeApres! + 1, r.finomApres! + 1).join("");
    expect(hauteurEstimee(entre)).toBeGreaterThanOrEqual(ECART_MIN_SYSTEME_PX);
    const apres = r.segments.slice(r.systemeApres! + 1).join("");
    expect(hauteurEstimee(apres)).toBeGreaterThanOrEqual(ECART_MIN_SYSTEME_PX);
  });
  it("i = 0 trop près de Finom : la place la plus tardive tient lieu de repli, 900 px d’écart avec Finom", () => {
    // intro et sections 1-2 courtes (Finom après la 2e), sections 3-5 longues : i = 0 est à moins de 900 px de Finom.
    const h =
      para(60) +
      section(1, 60) +
      section(2, 60) +
      section(3, 480) +
      section(4, 480) +
      section(5, 480);
    const r = placerEncarts({ html: h, gabarit: "analyse" });
    expect(r.finomApres).toBe(2);
    expect(r.systemeApres).toBe(4);
    const entre = r.segments.slice(r.finomApres! + 1, r.systemeApres! + 1).join("");
    expect(hauteurEstimee(entre)).toBeGreaterThanOrEqual(ECART_MIN_SYSTEME_PX);
  });
  it("aucune place ne tient 900 px avec Finom : Finom du milieu retiré, Systeme.io gardé", () => {
    const h = para(60) + section(1, 40) + section(2, 40) + section(3, 480);
    const r = placerEncarts({ html: h, gabarit: "analyse" });
    expect(r.finomApres).toBeNull();
    expect(r.finCible).toBe(true);
    expect(r.systemeApres).toBe(0);
  });
  it("article court à 390 px de large (moins de 900 px estimés) : ni encart du milieu ni Systeme.io", () => {
    const h = para(60) + section(1, 120);
    expect(hauteurEstimee(h)).toBeLessThan(900);
    const r = placerEncarts({ html: h, gabarit: "analyse" });
    expect(r.finomApres).toBeNull();
    expect(r.systemeApres).toBeNull();
    expect(r.finCible).toBe(true);
  });
  it("point imposé : l’emporte sur la 2e section et reste dans les bornes", () => {
    const h = article(5, 200);
    expect(placerEncarts({ html: h, gabarit: "faq", pointImpose: 4 }).finomApres).toBe(4);
    expect(placerEncarts({ html: h, gabarit: "faq", pointImpose: 99 }).finomApres).toBe(5);
  });
});

describe("placerEncartsActualite et places d’action", () => {
  // Textes de 300, 500 et 700 mots, répartis sur 0, 2 ou 4 titres.
  const texte = (mots: number, titres: number) =>
    titres === 0
      ? para(mots)
      : article(titres, Math.floor(mots / (titres + 1)), Math.floor(mots / (titres + 1)));

  for (const mots of [300, 500, 700]) {
    for (const titres of [0, 2, 4]) {
      it(`${mots} mots, ${titres} titres : morceaux recollés, règle des 900 px`, () => {
        const h = texte(mots, titres);
        const segments = segmenter(h);
        expect(segments.map((s) => s.html).join("")).toBe(h);
        const actions = placesAction(segments);
        expect(actions).toEqual(titres >= 4 ? [2] : []);
        const i = placerEncartsActualite(segments, actions);
        if (titres < 2) expect(i).toBeNull();
        if (i !== null) {
          expect(actions).not.toContain(i);
          expect(i).toBeGreaterThanOrEqual(1);
          expect(segments[i + 1]!.titre).toBe(true);
          const reste = segments
            .slice(i + 1)
            .map((s) => s.html)
            .join("");
          expect(hauteurEstimee(reste)).toBeGreaterThanOrEqual(ECART_MIN_SYSTEME_PX);
        }
      });
    }
  }

  it("texte long : avant la 2e section ; texte court : aucune place", () => {
    expect(placerEncartsActualite(segmenter(article(4, 500)), [2])).toBe(1);
    expect(placerEncartsActualite(segmenter(article(4, 40)), [2])).toBeNull();
  });

  it("deux encarts d’action à partir de 6 sections, jamais à une place déjà prise", () => {
    expect(placesAction(segmenter(article(6, 50)), { deux: true })).toEqual([2, 4]);
    expect(placesAction(segmenter(article(5, 50)), { deux: true })).toEqual([2]);
    expect(placesAction(segmenter(article(6, 50)), { deux: true, pris: [2, null] })).toEqual([
      3, 5,
    ]);
    // Deux sections entières au moins entre deux encarts, sinon un seul.
    expect(placesAction(segmenter(article(6, 50)), { deux: true, pris: [2, 5] })).toEqual([3]);
    expect(placesAction(segmenter(article(3, 50)), { deux: true })).toEqual([]);
  });
});
