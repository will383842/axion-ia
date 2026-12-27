// @vitest-environment node
/**
 * IMAGES-151 : les pages sans photo au manifeste ont pour image principale leur image de partage.
 * La page est rendue telle qu'elle est servie ; son `primaryImageOfPage` doit mener à un
 * `ImageObject` de même adresse, mêmes dimensions et même texte que `og:image`.
 */
import { existsSync } from "node:fs";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl/server", async (original) => ({
  ...(await original<typeof import("next-intl/server")>()),
  setRequestLocale: () => {},
}));

vi.mock("@/i18n/navigation", () => ({
  Link: (p: { href: string; children: React.ReactNode }) => <a href={p.href}>{p.children}</a>,
}));

import * as hub from "@/app/[locale]/faq/page";
import * as sujets from "@/app/[locale]/faq/par-thematique/page";
import * as categorie from "@/app/[locale]/faq/par-thematique/[categorie]/page";
import * as secteur from "@/app/[locale]/secteurs/[secteur]/page";
import { GET as carte } from "@/app/api/og/carte/page/[[...chemin]]/route";
import { FAQ_CATEGORIES } from "@/content/faq-categories";
import { CLIENT_SECTORS } from "@/content/sectors";
import { SITE_URL } from "@/lib/seo";
import { imageDePartageDesMetadonnees, noeudImageDePartage } from "@/lib/seo/image-de-partage";
import { PAGE_IMAGES_MANIFEST } from "@/lib/seo/page-images";

type Noeud = Record<string, unknown>;

const PAGES = [
  { chemin: "/faq", module: hub, params: {} },
  { chemin: "/faq/par-thematique", module: sujets, params: {} },
  ...FAQ_CATEGORIES.map((c) => ({
    chemin: `/faq/par-thematique/${c.slug}`,
    module: categorie,
    params: { categorie: c.slug },
  })),
  ...CLIENT_SECTORS.map((s) => ({
    chemin: `/secteurs/${s.slug}`,
    module: secteur,
    params: { secteur: s.slug },
  })),
];

/** Tous les nœuds d'un JSON-LD, `@graph` imbriqués compris. */
function aPlat(lu: Noeud | Noeud[]): Noeud[] {
  if (Array.isArray(lu)) return lu.flatMap(aPlat);
  return lu["@graph"] ? aPlat(lu["@graph"] as Noeud[]) : [lu];
}

const noeudsLd = (html: string): Noeud[] =>
  [...html.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)].flatMap((m) =>
    aPlat(JSON.parse(m[1]!) as Noeud | Noeud[]),
  );

describe("format annoncé d'une image de partage", () => {
  it.each([
    ["fichier JPEG", `${SITE_URL}/refonte/secteurs/og/btp.jpg`, "image/jpeg"],
    ["fichier JPEG avec version", `${SITE_URL}/refonte/secteurs/og/btp.jpg?v=2`, "image/jpeg"],
    ["adresse relative avec version", "/refonte/secteurs/og/btp.jpg?v=2", "image/jpeg"],
    ["carte calculée", `${SITE_URL}/api/og/carte/page/faq?v=3`, undefined],
    ["nom de fichier en paramètre seulement", `${SITE_URL}/api/og?f=btp.jpg`, undefined],
    ["adresse vide, mal saisie", "https://", undefined],
    ["adresse avec espace, mal saisie", "http://a b/c.jpg", "image/jpeg"],
  ])("%s", (_cas, url, format) => {
    const noeud: Noeud = noeudImageDePartage({ url, alt: "Aperçu" });
    expect(noeud.encodingFormat).toBe(format);
  });
});

describe("image principale = image de partage", () => {
  it("la liste contrôlée couvre le hub, les sujets, les catégories et les secteurs", () => {
    expect(FAQ_CATEGORIES.length).toBeGreaterThan(0);
    expect(CLIENT_SECTORS.length).toBeGreaterThan(0);
  });

  it.each(PAGES)(
    "$chemin",
    async ({ chemin, module, params }) => {
      const props = { params: Promise.resolve({ locale: "fr", ...params }) } as never;
      const og = imageDePartageDesMetadonnees(await module.generateMetadata(props))!;
      expect(og).not.toBeNull();

      const html = renderToStaticMarkup((await module.default(props)) as ReactElement);
      const noeuds = noeudsLd(html);
      const principales = noeuds.flatMap((n) =>
        n["primaryImageOfPage"] ? [(n["primaryImageOfPage"] as Noeud)["@id"]] : [],
      );
      expect(principales).toEqual([`${og.url}#image`]);
      const objets = noeuds.filter((n) => n["@id"] === `${og.url}#image`);
      expect(objets).toHaveLength(1);
      expect(objets[0]).toMatchObject({
        "@type": "ImageObject",
        url: og.url,
        contentUrl: og.url,
        name: og.alt,
        description: og.alt,
        width: og.width,
        height: og.height,
      });
      // Cartes pouvant contenir une photo de tiers : aucune licence annoncée.
      expect(objets[0]).not.toHaveProperty("license");
      expect(objets[0]).not.toHaveProperty("acquireLicensePage");

      // Le nœud complété est bien celui de la page (même `@id`), pas un nœud orphelin.
      const idPage = noeuds.find((n) => n["primaryImageOfPage"])!["@id"];
      expect(noeuds.filter((n) => n["@id"] === idPage).length).toBeGreaterThanOrEqual(
        ["/faq", "/faq/par-thematique"].includes(chemin) ? 1 : 2,
      );

      // Hub FAQ : un seul nœud de page, jamais deux `CollectionPage`.
      if (chemin === "/faq") {
        expect(noeuds.filter((n) => n["@type"] === "CollectionPage")).toHaveLength(1);
      }

      // L'image existe vraiment, aux dimensions annoncées.
      const url = new URL(og.url);
      expect(url.origin).toBe(SITE_URL);
      let octets: Buffer | string;
      if (url.pathname.startsWith("/api/og/carte/page/")) {
        const segments = url.pathname.slice("/api/og/carte/page/".length).split("/");
        const reponse = await carte(new Request(og.url), {
          params: Promise.resolve({ chemin: segments }),
        });
        expect(reponse.status).toBe(200);
        octets = Buffer.from(await reponse.arrayBuffer());
      } else {
        octets = `public${url.pathname}`;
        expect(existsSync(octets)).toBe(true);
      }
      const { width, height } = await sharp(octets).metadata();
      expect([width, height]).toEqual([og.width, og.height]);

      // Elle n'entre ni au manifeste ni, donc, dans les plans d'images.
      const declarees = PAGE_IMAGES_MANIFEST.flatMap((e) => e.images.map((i) => i.src));
      expect(declarees).not.toContain(url.pathname);
    },
    30_000,
  );
});
