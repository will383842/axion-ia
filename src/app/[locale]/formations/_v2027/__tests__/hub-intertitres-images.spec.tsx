/**
 * Hub /fr/formations v2027 : intertitres lisibles et images décrites.
 * Un seul H1, des H2 courts qui disent le sujet, aucun saut de niveau ; le dessin du héros porte un texte de
 * remplacement qui dit ce qu'il montre ; chaque image a ses dimensions, et celles hors du héros se chargent tard.
 */
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { CorpsFormations2027 } from "../CorpsHub";
import { HUB, HUB_SECTIONS } from "../contenu-2027";

const html = renderToStaticMarkup(await CorpsFormations2027());

const sansBalises = (x: string) =>
  x
    .replace(/<svg[\s\S]*?<\/svg>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&amp;/g, "&")
    .replace(/[\s\u00a0\u202f]+/g, " ")
    .trim();

const titres = [...html.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/g)].map((m) => ({
  niveau: Number(m[1]),
  texte: sansBalises(m[2] ?? ""),
}));

const mots = (x: string) => x.split(" ").filter((m) => /\p{L}/u.test(m));

const images = [...html.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);
const attribut = (img: string, nom: string) =>
  new RegExp(`\\s${nom}="([^"]*)"`).exec(img)?.[1] ?? null;

describe("hub formations : intertitres", () => {
  it("un seul H1, aucun saut de niveau", () => {
    expect(titres.filter((t) => t.niveau === 1)).toHaveLength(1);
    expect(titres[0]?.niveau).toBe(1);
    for (let i = 1; i < titres.length; i++) {
      const ecart = (titres[i]?.niveau ?? 0) - (titres[i - 1]?.niveau ?? 0);
      expect(ecart, titres[i]?.texte).toBeLessThanOrEqual(1);
    }
  });

  it("chaque H2 compte 8 mots au plus et n'est jamais vide", () => {
    const h2 = titres.filter((t) => t.niveau === 2);
    expect(h2.length).toBeGreaterThanOrEqual(6);
    for (const t of h2) {
      expect(mots(t.texte).length, t.texte).toBeGreaterThan(0);
      expect(mots(t.texte).length, t.texte).toBeLessThanOrEqual(8);
    }
  });

  it("les H2 de contenu nomment la formation IA", () => {
    for (const cle of ["commencer", "generales", "metiers", "secteurs", "faq"] as const) {
      const t = HUB_SECTIONS[cle];
      const complet = `${t.avant}${t.accent}${"apres" in t ? t.apres : ""}`;
      expect(complet, cle).toMatch(/formations? IA/i);
      expect(sansBalises(html)).toContain(sansBalises(complet));
    }
    expect(titres.some((t) => t.niveau === 2 && /Séminaire IA/.test(t.texte))).toBe(true);
  });
});

describe("hub formations : images", () => {
  it("le dessin du héros est décrit, sans être masqué aux lecteurs d'écran", () => {
    const heros = images.find((i) => i.includes("carte-formations.svg"));
    expect(heros).toBeDefined();
    expect(attribut(heros ?? "", "alt")).toBe(HUB.altVisuel);
    expect(heros).not.toMatch(/aria-hidden="true"/);
    expect(HUB.altVisuel).toMatch(/formation IA en entreprise/);
    expect(HUB.altVisuel.length).toBeLessThanOrEqual(150);
  });

  it("chaque image a ses dimensions ; hors du héros, chargement différé", () => {
    for (const img of images) {
      expect(attribut(img, "width"), img).toMatch(/^\d+$/);
      expect(attribut(img, "height"), img).toMatch(/^\d+$/);
      if (!img.includes("carte-formations.svg")) {
        expect(attribut(img, "loading"), img).toBe("lazy");
      }
    }
  });

  it("textes de remplacement des dessins de la page : ni tiret long, ni nom de marque tronqué", () => {
    const dessins = images.filter((i) => /src="\/refonte\//.test(i));
    expect(dessins.length).toBeGreaterThan(0);
    for (const img of dessins) {
      const alt = attribut(img, "alt") ?? "";
      expect(alt, img).not.toContain("\u2014");
      expect(alt.replace(/Axion-IA\.com/g, ""), img).not.toMatch(/Axion-IA/);
    }
  });
});
