/**
 * IMAGES-153 — les illustrations faites par IA déclarées dans le plan d'images des services
 * n'annoncent aucune licence, ni dans le plan, ni dans les données structurées des pages.
 */
import { describe, expect, it, vi } from "vitest";

import { GET } from "@/app/sitemap-images-services.xml/route";
import { estFichierFaitParIa } from "@/content/galerie/images-ia";
import { buildImageGraphJsonLd, buildPageImageGraphJsonLd } from "@/lib/seo";
import { PAGE_IMAGES_MANIFEST } from "@/lib/seo/page-images";

// Les deux illustrations ne sont que sur la page certification : sans ce drapeau, le plan les tait.
vi.mock("@/server/qualiopi/config/flag", async (charger) => ({
  ...(await charger<object>()),
  isQualiopiCertificationObtenue: () => true,
}));

const IA = [
  "/illustrations/formations/salle-formation-ia-entreprise-sur-site.avif",
  "/illustrations/formations/formateur-ia-claude-atelier-pme.avif",
];

describe("illustrations faites par IA", () => {
  it("reconnaît ces fichiers, et eux seuls dans le manifeste des pages", () => {
    const reconnues = PAGE_IMAGES_MANIFEST.flatMap((p) => p.images)
      .map((i) => i.src)
      .filter((src) => estFichierFaitParIa(src));
    expect([...new Set(reconnues)].sort()).toEqual([...IA].sort());
  });

  it("reconnaît aussi l'adresse avec sa version", () => {
    for (const src of IA) expect(estFichierFaitParIa(`${src}?v=2`)).toBe(true);
    expect(estFichierFaitParIa("/illustrations/une-autre-image.avif?v=2")).toBe(false);
  });

  it("reconnaît l'adresse avec une ancre, ou une requête qui finit comme un fichier", () => {
    for (const src of IA) {
      for (const suite of ["#a", "?v=2#a", "?f=x.png"]) {
        expect(estFichierFaitParIa(`${src}${suite}`), `${src}${suite}`).toBe(true);
      }
    }
    expect(estFichierFaitParIa("/illustrations/une-autre-image.avif#a")).toBe(false);
  });

  it("plan d'images des services : déclarées, sans image:license", async () => {
    const xml = await GET().text();
    const blocs = xml.split("<image:image>").slice(1);
    for (const src of IA) {
      const siens = blocs.filter((b) => b.includes(src));
      expect(siens.length).toBeGreaterThan(0);
      for (const bloc of siens) expect(bloc.split("</image:image>")[0]).not.toContain("license");
    }
  });

  it("données structurées : ni licence, ni titulaire, ni « © » ; le crédit reste", () => {
    let vues = 0;
    for (const page of PAGE_IMAGES_MANIFEST) {
      if (!page.images.some((i) => IA.includes(i.src))) continue;
      const graphe = buildPageImageGraphJsonLd({ locale: "fr", path: page.path });
      for (const noeud of graphe?.["@graph"] ?? []) {
        if (!IA.some((src) => noeud.contentUrl.endsWith(src))) continue;
        vues += 1;
        for (const cle of ["license", "acquireLicensePage", "copyrightHolder", "copyrightNotice"]) {
          expect(noeud).not.toHaveProperty(cle);
        }
        expect(noeud).toHaveProperty("creditText", "Axion-IA.com");
      }
    }
    expect(vues).toBeGreaterThan(0);
  });

  it("bandeau d'équipe des pages « sites web » : aucune licence non plus, hors du manifeste", () => {
    const image = { name: "n", alt: "a", width: 1961, height: 802 };
    const [bandeau, temoin] = buildImageGraphJsonLd({
      locale: "fr",
      images: [
        { ...image, src: "/illustrations/home-bandeau-team.avif" },
        { ...image, src: "/illustrations/une-autre-image.avif" },
      ],
    })["@graph"];
    for (const cle of ["license", "acquireLicensePage", "copyrightHolder", "copyrightNotice"]) {
      expect(bandeau).not.toHaveProperty(cle);
      expect(temoin).toHaveProperty(cle);
    }
    expect(bandeau).toHaveProperty("creditText", "Axion-IA.com");
  });
});
