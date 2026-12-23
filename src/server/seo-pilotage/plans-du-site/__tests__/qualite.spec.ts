import { describe, expect, it } from "vitest";
import {
  defautsDUnPlan,
  doublonsEntrePlans,
  estPlanDePages,
  locEstCanonique,
  IMAGES_PAR_PAGE_MAX,
  MOTIFS_INFO,
} from "../qualite";

const H = "https://axion-ia.com";
const url = (loc: string, images: string[] = []) =>
  `<url><loc>${loc}</loc>${images.map((i) => `<image:image><image:loc>${i}</image:loc></image:image>`).join("")}</url>`;
const plan = (...u: string[]) => `<urlset>${u.join("")}</urlset>`;

describe("qualité des plans", () => {
  it("loc canonique : https, hôte nu, sans requête ni barre finale", () => {
    expect(locEstCanonique(`${H}/fr/a`)).toBe(true);
    expect(locEstCanonique(`${H}/`)).toBe(true);
    expect(locEstCanonique(`https://www.axion-ia.com/fr/a`)).toBe(false);
    expect(locEstCanonique(`${H}/fr/a/`)).toBe(false);
    expect(locEstCanonique(`${H}/fr/a?x=1`)).toBe(false);
    expect(locEstCanonique(`http://axion-ia.com/fr/a`)).toBe(false);
  });
  it("plan propre : aucun défaut", () => {
    expect(defautsDUnPlan("/p.xml", plan(url(`${H}/fr/a`, [`${H}/i/a.jpg`])))).toEqual([]);
  });
  it("image hors de nos hôtes, optimiseur, loc non canonique, hreflang composé", () => {
    const xml = `<urlset>${url(`${H}/fr/a/`, ["https://images.exemple.test/x.jpg", `${H}/_next/image?url=a&w=1200`])}<xhtml:link hreflang="fr-FR" href="x"/></urlset>`;
    const m = defautsDUnPlan("/p.xml", xml).map((d) => d.motif);
    expect(m.sort()).toEqual(
      ["hreflang_compose", "image_hors_hote", "image_via_optimiseur", "loc_non_canonique"].sort(),
    );
  });
  it("plus de 1 000 images pour une même page", () => {
    const imgs = Array.from({ length: IMAGES_PAR_PAGE_MAX + 1 }, (_, i) => `${H}/i/${i}.jpg`);
    const r = defautsDUnPlan("/p.xml", plan(url(`${H}/fr/a`, imgs)));
    expect(r.map((d) => d.motif)).toEqual(["trop_d_images"]);
  });
  it("doublon entre deux plans de pages ; pas de doublon dans un seul plan", () => {
    const a = { chemin: "/a.xml", xml: plan(url(`${H}/fr/x`), url(`${H}/fr/y`)) };
    const b = { chemin: "/b.xml", xml: plan(url(`${H}/fr/x`), url(`${H}/fr/z`)) };
    expect(doublonsEntrePlans([a, b])).toEqual([
      { motif: "doublon_entre_plans", chemin: "/a.xml + /b.xml", exemple: `${H}/fr/x`, nombre: 1 },
    ]);
    expect(doublonsEntrePlans([a])).toEqual([]);
  });
  it("plan d'images distingué d'un plan de pages par son chemin (carrières annote des images)", () => {
    expect(estPlanDePages("/sitemap/pages.xml")).toBe(true);
    expect(estPlanDePages("/sitemap-carrieres.xml")).toBe(true);
    expect(estPlanDePages("/sitemap-images-blog.xml")).toBe(false);
    expect(estPlanDePages("/sitemaps/images-fr.xml")).toBe(false);
  });
  it("loc avec majuscule ou de plus de 2 048 caractères : non canonique", () => {
    expect(locEstCanonique(`${H}/fr/A`)).toBe(false);
    expect(locEstCanonique(`${H}/fr/${"a".repeat(2_048)}`)).toBe(false);
  });
  it("images Unsplash et balises ignorées : comptées, motifs « info » (sans alerte)", () => {
    const xml = `<urlset><url><loc>${H}/fr/a</loc><changefreq>weekly</changefreq><priority>0.5</priority><image:image><image:loc>https://images.unsplash.com/photo-1</image:loc><image:title>t</image:title></image:image></url></urlset>`;
    const r = defautsDUnPlan("/sitemap-carrieres.xml", xml);
    expect(r.map((d) => [d.motif, d.nombre]).sort()).toEqual(
      [
        ["balise_ignoree", 3],
        ["image_unsplash", 1],
      ].sort(),
    );
    for (const d of r) expect(MOTIFS_INFO.has(d.motif)).toBe(true);
  });
});
