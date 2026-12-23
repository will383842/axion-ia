import { describe, expect, it } from "vitest";

import { buildOrganizationJsonLd } from "@/lib/seo";
import { buildGalleryHubGraph, type HubImage } from "../image-jsonld-graph.service";

const img = (n: number, extra: Partial<HubImage> = {}): HubImage => ({
  id: `id-${n}`,
  slug: `image-${n}`,
  filePath: `images/image-${n}.webp`,
  width: 1200,
  height: 1200,
  fileHash: null,
  updatedAt: new Date("2026-01-02T00:00:00Z"),
  publishedAt: new Date("2026-01-01T00:00:00Z"),
  createdAt: new Date("2025-12-31T00:00:00Z"),
  copyrightHolder: null,
  licenseType: null,
  licenseUrl: null,
  ...extra,
});

const base = {
  locale: "fr" as const,
  pageUrl: "https://axion-ia.com/fr/galerie",
  hubModule: null,
  breadcrumb: [{ name: "Accueil", url: "https://axion-ia.com/fr" }],
};

type Noeud = Record<string, unknown>;
const graphe = (args: Partial<Parameters<typeof buildGalleryHubGraph>[0]> = {}) =>
  buildGalleryHubGraph({ ...base, totalImages: 243, images: [img(1), img(2), img(3)], ...args })[
    "@graph"
  ] as Noeud[];

const typesDe = (n: Noeud) => ([] as unknown[]).concat(n["@type"]);
const listes = (g: Noeud[]) => g.filter((n) => n["@type"] === "ItemList");
const imagesDe = (g: Noeud[]) =>
  listes(g).flatMap((l) =>
    (l.itemListElement as Array<{ item: Noeud }>).map((e) => e.item).filter((i) => i["@type"]),
  );

describe("JSON-LD du hub", () => {
  it("un seul nœud de page, CollectionPage + ImageGallery, avec fil d'Ariane et image principale", () => {
    const pages = graphe().filter((n) =>
      typesDe(n).some((t) => t === "WebPage" || t === "CollectionPage"),
    );
    expect(pages).toHaveLength(1);
    expect(pages[0]!["@type"]).toEqual(["CollectionPage", "ImageGallery"]);
    expect(pages[0]!.breadcrumb).toEqual({ "@id": `${base.pageUrl}#breadcrumb` });
    expect(pages[0]!.isPartOf).toBeDefined();
    expect(pages[0]!.primaryImageOfPage).toEqual({
      "@id": "https://axion-ia.com/fr/galerie/image-1#image",
    });
  });

  it("chaque ImageObject porte licence, page d'acquisition, crédit, créateur et mention", () => {
    const images = imagesDe(graphe());
    expect(images).toHaveLength(3);
    for (const i of images) {
      for (const cle of [
        "license",
        "acquireLicensePage",
        "creditText",
        "creator",
        "copyrightNotice",
      ]) {
        expect(i[cle], cle).toBeTruthy();
      }
      // la page d'acquisition est la fiche, pas le hub
      expect(i.acquireLicensePage).toBe(i.url);
    }
  });

  it("numberOfItems = longueur réelle, pas le total de la vue", () => {
    const [liste] = listes(graphe());
    expect(liste!.numberOfItems).toBe((liste!.itemListElement as unknown[]).length);
    expect(liste!.numberOfItems).toBe(3);
  });

  it("aucun @id en double, même si une image figure dans deux sections", () => {
    const g = graphe({
      sections: [
        { name: "A", url: `${base.pageUrl}?module=audits`, images: [img(1), img(2)] },
        { name: "B", url: `${base.pageUrl}?module=ville`, images: [img(2), img(3)] },
      ],
    });
    expect(listes(g)).toHaveLength(2);
    expect(listes(g).map((l) => l.name)).toEqual(["A", "B"]);
    const ids = JSON.stringify(g).match(/"@id":"[^"]+"/g)!;
    const decrits = [...g, ...imagesDe(g)].map((n) => n["@id"]).filter(Boolean);
    expect(new Set(decrits).size).toBe(decrits.length);
    expect(ids.length).toBeGreaterThan(0);
  });

  it("une seule entité : Organization et WebSite se nomment « Axion-IA.com »", () => {
    const g = graphe();
    const org = g.find((n) => n["@type"] === "Organization");
    const site = g.find((n) => n["@type"] === "WebSite");
    expect(org?.name).toBe("Axion-IA.com");
    expect(site?.name).toBe("Axion-IA.com");
    // un seul nom par @id, dans tout le graphe
    const noms = new Map<string, Set<unknown>>();
    const visiter = (v: unknown): void => {
      if (Array.isArray(v)) return v.forEach(visiter);
      if (v && typeof v === "object") {
        const o = v as Record<string, unknown>;
        if (typeof o["@id"] === "string" && o.name !== undefined) {
          noms.set(o["@id"], (noms.get(o["@id"]) ?? new Set()).add(o.name));
        }
        Object.values(o).forEach(visiter);
      }
    };
    visiter(g);
    for (const [id, set] of noms) expect(set.size, id).toBe(1);
    const orgId = org!["@id"] as string;
    expect([...(noms.get(orgId) ?? [])]).toEqual(["Axion-IA.com"]);
  });

  it("le nom de l'Organization est celui de buildOrganizationJsonLd", () => {
    const org = graphe().find((n) => n["@type"] === "Organization");
    expect(org?.name).toBe(buildOrganizationJsonLd({ locale: "fr" }).name);
  });

  it("sur la liste, creator se réduit à { @id } comme sur la fiche", () => {
    const org = graphe().find((n) => n["@type"] === "Organization");
    for (const i of imagesDe(graphe())) {
      expect(i.creator).toEqual({ "@id": org!["@id"] });
    }
  });

  it("le libellé de secours cite « Axion-IA.com »", () => {
    const page = graphe().find((n) =>
      ([] as unknown[]).concat(n["@type"]).includes("CollectionPage"),
    );
    expect(String(page?.description)).toContain("Axion-IA.com");
    expect(String(page?.description)).not.toMatch(/Axion-IA(?!\.com)/);
  });
});
