// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { sanitizeContentGenHtml } from "@/server/content-gen/shared/html-sanitizer";
import {
  figuresUnsplashDe,
  reinsererPhotosAnciennes,
} from "@/server/content-gen/images/reinserer-photos-refresh";

const fig = (id: string, alt = `Alt ${id}`) =>
  `<figure><img src="https://images.unsplash.com/photo-${id}?w=1600" alt="${alt}" loading="lazy" width="1600" height="1067" />` +
  `<figcaption>Photo : <a href="https://unsplash.com/@p${id}">P${id}</a> sur <a href="https://unsplash.com/?utm_source=axion-ia">Unsplash</a></figcaption></figure>`;
const h2s = (n: number) =>
  Array.from({ length: n }, (_, i) => `<h2>Section ${i + 1}</h2><p>Texte ${i + 1}</p>`).join("");
const nbFigures = (h: string) => (h.match(/<figure\b/g) ?? []).length;

describe("reinsererPhotosAnciennes (F130)", () => {
  const ancien = `${h2s(1)}${fig("aaa")}${h2s(2)}${fig("bbb")}${fig("ccc")}`;

  it("reprend au plus 2 figures, alt et crédit intacts, devant des H2 répartis", () => {
    const r = reinsererPhotosAnciennes(h2s(6), ancien);
    expect(nbFigures(r)).toBe(2);
    expect(r).toContain(fig("aaa"));
    expect(r).toContain(fig("bbb"));
    expect(r).not.toContain("photo-ccc");
    // chaque figure précède un H2, jamais le premier
    expect(r.startsWith("<h2>Section 1")).toBe(true);
    const iA = r.indexOf("photo-aaa");
    const iB = r.indexOf("photo-bbb");
    expect(iA).toBeLessThan(iB);
    expect(r.slice(iA).search(/<h2/)).toBeGreaterThan(0);
  });

  it("ne double pas une photo déjà présente dans le nouveau corps", () => {
    const nouveau = reinsererPhotosAnciennes(`${h2s(2)}${fig("aaa")}${h2s(4)}`, ancien);
    expect((nouveau.match(/photo-aaa/g) ?? []).length).toBe(1);
    expect(nbFigures(nouveau)).toBe(2); // aaa déjà là + une reprise (plafond 2)
    expect(nouveau).toContain("photo-bbb");
  });

  it("n'ajoute rien si le corps neuf porte déjà 2 photos", () => {
    const nouveau = `${h2s(2)}${fig("xxx")}${fig("yyy")}${h2s(3)}`;
    expect(reinsererPhotosAnciennes(nouveau, ancien)).toBe(nouveau);
  });

  it("ne reprend pas la photo d'en-tête", () => {
    const r = reinsererPhotosAnciennes(h2s(6), ancien, {
      heroImageUrls: ["https://images.unsplash.com/photo-aaa?w=1600", null],
    });
    expect(r).not.toContain("photo-aaa");
    expect(r).toContain("photo-bbb");
    expect(r).toContain("photo-ccc");
  });

  it("corps inchangé : ancien corps sans photo, nouveau corps sans H2, entrées vides", () => {
    const n = h2s(5);
    expect(reinsererPhotosAnciennes(n, h2s(3))).toBe(n);
    expect(reinsererPhotosAnciennes(n, null)).toBe(n);
    expect(reinsererPhotosAnciennes("<p>court</p>", ancien)).toBe("<p>court</p>");
    expect(reinsererPhotosAnciennes(h2s(1), ancien)).toBe(h2s(1));
  });

  it("une seule photo : placée au milieu, après le premier H2", () => {
    const r = reinsererPhotosAnciennes(h2s(4), fig("aaa"));
    expect(nbFigures(r)).toBe(1);
    expect(r.indexOf("photo-aaa")).toBeGreaterThan(r.indexOf("Section 1"));
  });

  it("figure Unsplash sans lien unsplash.com dans le figcaption : non reprise", () => {
    const sansLien = (id: string) =>
      `<figure><img src="https://images.unsplash.com/photo-${id}?w=1600" alt="Alt ${id}" />` +
      `<figcaption>Photo : Jean Dupont</figcaption></figure>`;
    const sansCaption = `<figure><img src="https://images.unsplash.com/photo-zzz?w=1600" alt="z" /></figure>`;
    const lienAilleurs = `<figure><img src="https://images.unsplash.com/photo-yyy?w=1600" alt="y" /><figcaption>Photo : <a href="https://exemple.fr/unsplash.com">X</a></figcaption></figure>`;
    expect(figuresUnsplashDe(`${sansLien("aaa")}${sansCaption}${lienAilleurs}`)).toEqual([]);
    const ancien = `${sansLien("aaa")}${fig("bbb")}`;
    const r = reinsererPhotosAnciennes(h2s(5), ancien);
    expect(r).not.toContain("photo-aaa");
    expect(r).toContain(fig("bbb"));
  });

  it("figuresUnsplashDe ignore les figures non Unsplash et les doublons", () => {
    const html = `<figure><img src="/x.png" alt="x"/></figure>${fig("aaa")}${fig("aaa")}`;
    expect(figuresUnsplashDe(html).map((f) => f.cle)).toEqual(["photo-aaa"]);
  });
});

describe("content-publish-worker : branché sur le refresh seulement", () => {
  const src = readFileSync("src/server/queue/workers/content-publish-worker.ts", "utf8");
  it("appelle la reprise uniquement quand refreshArticleId est présent", () => {
    expect(src).toMatch(
      /refreshArticleId\s*\?\s*reinsererPhotosAnciennes\(bodyHtml, refreshAncienCorps/,
    );
    expect(src).toContain("heroImageUrls: [heroImageFilePath, refreshImageEnTete]");
  });
});

describe("figure réinsérée et assainissement (F130)", () => {
  it("passe sanitizeContentGenHtml en gardant alt et liens de crédit", () => {
    const r = reinsererPhotosAnciennes(h2s(5), `${fig("aaa", "Atelier de couture")}`);
    const propre = sanitizeContentGenHtml(r);
    expect(propre).toContain("<figure");
    expect(propre).toContain('alt="Atelier de couture"');
    expect(propre).toContain("https://unsplash.com/@paaa");
    expect(propre).toContain("https://unsplash.com/?utm_source=axion-ia");
    expect(propre).toContain("<figcaption>");
  });
});
