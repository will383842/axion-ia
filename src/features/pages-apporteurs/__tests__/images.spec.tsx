/** L'image propre à chaque page guide : textes, page rendue, données structurées, plan du site. */
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { GET } from "@/app/sitemap-recrutement.xml/route";
import { SITE_URL } from "@/lib/site-url";

import { Infographie } from "../blocs/Infographie";
import { chiffresPages } from "../chiffres";
import { PageApporteurs } from "../gabarits/Page";
import {
  HAUTEUR_IMAGE,
  LARGEUR_IMAGE,
  TEXTES_IMAGES,
  cheminImage,
  idImageGuide,
  imageDuGuide,
} from "../images/image-page";
import { developper } from "../jetons";
import { tournuresInterditesApporteurs } from "../mots-interdits";
import { pagesOuvertes } from "../publication";
import { entreeParSlug } from "../registre";
import { donneesStructurees } from "../seo";
import { CONTENUS, RACINE, TEMOIN, temoin } from "./essais";

// Base joignable et vide : les seules pages ouvertes sont celles du code.
vi.mock("@/lib/prisma", () => ({ prisma: { setting: { findMany: async () => [] } } }));

const slugs = readdirSync(CONTENUS)
  .filter((f) => f.endsWith(".json"))
  .map((f) => f.slice(0, -5))
  .sort();
const textes = Object.entries(TEXTES_IMAGES);
const EN_PLUS =
  /garanti|certifié|qualiopi|diagnostic ia|commission réduite|sans risque|(?<!sans )\bpatron|freelance|grenoble|\bTPE\b|grands groupes|\bETI\b|!/i;

describe("textes des images", () => {
  it("chaque page a ses textes, et rien de plus", () => {
    expect(Object.keys(TEXTES_IMAGES).sort()).toEqual(slugs);
  });

  it.each(textes)("%s : longueurs, accent et mots permis", (slug, t) => {
    expect(t.titre.length).toBeLessThanOrEqual(60);
    expect(t.titre).toContain(t.accent);
    expect(t.points).toHaveLength(3);
    for (const p of t.points) expect(p.length).toBeLessThanOrEqual(45);
    expect(t.alt.length).toBeGreaterThanOrEqual(80);
    expect(t.alt.length).toBeLessThanOrEqual(140);
    expect(t.alt).not.toMatch(/^image d/i);
    expect(t.legende.length).toBeGreaterThanOrEqual(90);
    expect(t.legende.length).toBeLessThanOrEqual(170);
    const tout = [t.titre, ...t.points, t.alt, t.legende];
    for (const x of tout) {
      expect(tournuresInterditesApporteurs(x, entreeParSlug(slug) ?? undefined)).toEqual([]);
      expect(x).not.toMatch(EN_PLUS);
    }
  });

  it.each([
    ["titre", (t: (typeof textes)[number][1]) => t.titre],
    ["alt", (t: (typeof textes)[number][1]) => t.alt],
    ["légende", (t: (typeof textes)[number][1]) => t.legende],
    ["trio de points", (t: (typeof textes)[number][1]) => t.points.join("|")],
  ])("aucun %s repris d'une page à l'autre", (_, lire) => {
    const valeurs = textes.map(([, t]) => lire(t).toLowerCase());
    expect(new Set(valeurs).size).toBe(valeurs.length);
  });

  it("chaque page a son fichier, de 90 Ko au plus", () => {
    for (const slug of slugs) {
      const fichier = join(RACINE, "public", cheminImage(slug));
      expect(existsSync(fichier), slug).toBe(true);
      expect(statSync(fichier).size, slug).toBeLessThanOrEqual(90 * 1024);
    }
  });
});

describe("page avec image", () => {
  const page = developper(temoin(), chiffresPages(true));
  const entree = entreeParSlug(TEMOIN)!;

  it("img, texte alternatif, dimensions et légende", async () => {
    const html = renderToStaticMarkup(await PageApporteurs({ page: temoin(), entree }));
    const figure = html.match(/<figure class="aa-infographie">.*?<\/figure>/s)?.[0] ?? "";
    expect(figure).toContain(`src="${cheminImage(TEMOIN)}"`);
    expect(figure).toContain(`width="${LARGEUR_IMAGE}"`);
    expect(figure).toContain(`height="${HAUTEUR_IMAGE}"`);
    expect(figure).toContain('loading="lazy"');
    expect(figure).toContain('decoding="async"');
    expect(figure).toMatch(/alt="[^"]{80,}"/);
    expect(figure).toContain("<figcaption>");
  });

  it("ImageObject complet, désigné par la page", () => {
    const noeuds = donneesStructurees(page, entree);
    const image = noeuds.find((n) => n["@type"] === "ImageObject")!;
    expect(noeuds.find((n) => n["@type"] === "WebPage")!["primaryImageOfPage"]).toEqual({
      "@id": idImageGuide(TEMOIN),
    });
    expect(image["@id"]).toBe(idImageGuide(TEMOIN));
    expect(image["contentUrl"]).toBe(`${SITE_URL}${cheminImage(TEMOIN)}`);
    for (const cle of [
      "width",
      "height",
      "caption",
      "description",
      "inLanguage",
      "creditText",
      "creator",
      "copyrightNotice",
      "license",
      "acquireLicensePage",
    ])
      expect(image[cle], cle).toBeTruthy();
    expect(image).not.toHaveProperty("uploadDate");
    expect(JSON.stringify(image)).not.toMatch(/digitalSourceType|isBasedOn/);
  });

  it("une page sans image connue n'affiche rien et n'émet rien", () => {
    expect(imageDuGuide("page-inconnue")).toBeNull();
    expect(renderToStaticMarkup(<Infographie slug="page-inconnue" />)).toBe("");
    const sans = donneesStructurees({ ...page, slug: "page-inconnue" }, entree);
    expect(JSON.stringify(sans)).not.toMatch(/ImageObject|primaryImageOfPage/);
  });
});

it("plan du site : une image par guide ouvert, et aucune pour les autres", async () => {
  const xml = await (await GET()).text();
  expect(xml).toContain('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"');
  const images = [...xml.matchAll(/<image:loc>([^<]+)<\/image:loc>/g)].map((m) => m[1]);
  const ouvertes = (await pagesOuvertes()).map((p) => `${SITE_URL}${cheminImage(p.entree.slug)}`);
  expect(ouvertes.length).toBeGreaterThan(0);
  expect([...images].sort()).toEqual([...ouvertes].sort());
  for (const url of images)
    expect(existsSync(join(RACINE, "public", url!.slice(SITE_URL.length)))).toBe(true);
  expect(xml).not.toMatch(/image:title|image:caption/);
});
