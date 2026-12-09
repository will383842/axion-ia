import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { buildPageImageGraphJsonLd, buildImageGraphJsonLd } from "@/lib/seo";
import { getPageImages } from "@/lib/seo/page-images";
import { CLIENT_SECTORS } from "@/content/sectors";

const DROITS = [
  "license",
  "acquireLicensePage",
  "creator",
  "copyrightHolder",
  "copyrightNotice",
  "creditText",
] as const;

type Noeud = Record<string, unknown> & { contentUrl: string };

describe("licences d'images : aucune déclaration de droits sur une photo tierce", () => {
  const pages = CLIENT_SECTORS.map((s) => `/secteurs/${s.slug}`);

  it("une page de secteur porte au moins une photo tierce (le test regarde quelque chose)", () => {
    const n = pages.flatMap((p) => getPageImages(p)).filter((i) => i.origin === "unsplash").length;
    expect(n).toBeGreaterThan(0);
  });

  it("chaque image origin « unsplash » du manifeste sort sans aucune des 6 propriétés de droits", () => {
    for (const path of pages) {
      const tierces = getPageImages(path).filter((i) => i.origin === "unsplash");
      if (tierces.length === 0) continue;
      const graphe = buildPageImageGraphJsonLd({ locale: "fr", path });
      const noeuds = (graphe?.["@graph"] ?? []) as unknown as Noeud[];
      for (const im of tierces) {
        const noeud = noeuds.find((n) => n.contentUrl.endsWith(im.src));
        expect(noeud, `${path} ${im.src}`).toBeDefined();
        for (const k of DROITS) expect(noeud, `${path} ${im.src} ${k}`).not.toHaveProperty(k);
      }
    }
  });

  it("nos propres images gardent leurs droits, nom dérivé de la marque", () => {
    const g = buildImageGraphJsonLd({
      locale: "fr",
      images: [{ src: "/a.png", name: "n", alt: "a", datePublished: "2026-03-02" }],
    });
    const n = g["@graph"][0] as Record<string, unknown>;
    for (const k of DROITS) expect(n).toHaveProperty(k);
    expect(n.copyrightNotice).toBe("© 2026 Axion-IA — CC BY 4.0");
  });

  it("sans date fournie, aucune année n'est inventée", () => {
    const g = buildImageGraphJsonLd({
      locale: "fr",
      images: [{ src: "/a.png", name: "n", alt: "a" }],
    });
    expect((g["@graph"][0] as Record<string, unknown>).copyrightNotice).toBe(
      "© Axion-IA — CC BY 4.0",
    );
  });

  it("aucune année « 2026 » écrite en dur dans la fabrique", () => {
    const src = readFileSync("src/lib/seo.ts", "utf8");
    expect(src).not.toMatch(/©\s*\$\{organizationName\}\s*2026/);
  });
});
