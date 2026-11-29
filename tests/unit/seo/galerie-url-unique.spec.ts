// @vitest-environment node
//
// G0 — une seule URL de visuel, du JSON-LD au DOM.
//
// Le défaut verrouillé ici : trois endroits publiaient TROIS URLs différentes
// pour la même image.
//   1. la page détail affichait un variant CDN (`/image-bank/{id}/image-lg.webp`)
//      tandis que son JSON-LD déclarait `contentUrl = siteUrl + filePath` ;
//   2. le hub forgeait `contentUrl` à partir du slug de traduction
//      (`/images/{slug}.webp`), convention du seed fausse pour tout upload admin
//      (`/image-bank/{uuid}/…`) ;
//   3. le sitemap images déclarait l'index `/galerie/` en 308.
//
// Ce que Google Images recoupe, c'est l'URL SERVIE dans le DOM contre l'URL
// DÉCLARÉE en `contentUrl` / `<image:loc>`. Elles doivent donc être identiques,
// et dérivées de la même source de vérité : `ImageAsset.filePath`.

import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { buildGalleryHubGraph } from "@/server/image-bank/services/image-jsonld-graph.service";

function source(relatif: string): string {
  return readFileSync(path.join(process.cwd(), relatif), "utf8");
}

/**
 * Retire les commentaires : nos explications citent souvent le code fautif.
 *
 * ⚠️ Les `//` d'abord (comme `sansCommentairesStrict` de sitemap-hygiene.spec) :
 * un `/*` qui apparaît DANS un commentaire de ligne — il y en a un dans les
 * commentaires de metadata de la page détail — ouvrirait sinon un faux bloc qui
 * avalerait le code jusqu'au prochain fermant de bloc (ici la première
 * accolade-commentaire JSX, 150 lignes plus bas). Le `(^|[^:])` protège les
 * `https://`.
 */
function sansCommentaires(src: string): string {
  return src.replace(/(^|[^:])\/\/[^\n]*/g, "$1").replace(/\/\*[\s\S]*?\*\//g, "");
}

const DETAIL = sansCommentaires(source("src/app/[locale]/galerie/[slug]/page.tsx"));

describe("détail galerie — <picture> natif, getImageProps seulement (G0)", () => {
  it("n'importe de next/image QUE getImageProps (jamais le composant)", () => {
    expect(DETAIL, "le composant <Image> est revenu sur l'image principale").not.toMatch(
      /import\s+(?:Image|\*\s+as\s+\w+)\s+from\s+["']next\/image["']/,
    );
    const importNomme = DETAIL.match(
      /import\s+(?:type\s+)?\{([^}]+)\}\s+from\s+["']next\/image["']/,
    );
    expect(importNomme, "getImageProps doit venir de next/image").not.toBeNull();
    const symboles = (importNomme![1] ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    expect(symboles, "seul `getImageProps` est autorisé dans l'import").toEqual(["getImageProps"]);
  });

  it("rend une image principale en <picture> avec un srcSet responsive", () => {
    expect(DETAIL).toContain("<picture>");
    expect(DETAIL).toContain('type="image/avif"');
    // Le srcSet vient de getImageProps : c'est ce qui évite au mobile de
    // télécharger l'AVIF pleine taille (227 Ko au lieu de ~40 Ko).
    expect(DETAIL, "le srcSet responsive a disparu de l'image principale").toContain(
      "srcSet={heroSrcSet}",
    );
    expect(DETAIL).toContain("sizes={heroSrcSizes}");
  });

  it("précharge explicitement l'image LCP et ne la décode plus en async", () => {
    expect(DETAIL).toContain('fetchPriority="high"');
    expect(
      DETAIL,
      "getImageProps n'émet aucun <link rel=preload> : le preload doit être explicite",
    ).toContain("preload(avifPath ?? contentUrl");
    expect(DETAIL, "l'image LCP ne doit plus être décodée en async").not.toContain(
      'decoding="async"',
    );
    expect(DETAIL.toLowerCase()).not.toContain('loading="lazy"');
  });

  it("construit le src du <img> depuis filePath (contentUrl du JSON-LD)", () => {
    // Le JSON-LD (image-seo.service) calcule `contentUrl = absoluteUrl(siteUrl,
    // image.filePath)` : le DOM doit réutiliser cette même valeur, pas un variant.
    expect(DETAIL).toContain("absoluteUrl(siteUrl, image.filePath)");
    expect(DETAIL).toContain("src={contentUrl}");
    // Le slug de traduction ne fabrique plus l'URL du visuel.
    expect(DETAIL).not.toMatch(/\/images\/\$\{[^}]*\.slug\}/);
    expect(DETAIL, "un variant CDN est revenu dans l'image principale").not.toContain(
      "image-lg.webp",
    );
  });
});

// ── Hub galerie — test de COMPORTEMENT (plus de `toContain` sur la source) ────
//
// Le contenu réel du graphe est la seule chose qui compte : on exécute
// `buildGalleryHubGraph` et on lit le `contentUrl` publié pour l'image.

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com";

function contentUrls(filePaths: string[]): string[] {
  const graph = buildGalleryHubGraph({
    locale: "fr",
    pageUrl: `${SITE_URL}/fr/galerie`,
    totalImages: filePaths.length,
    images: filePaths.map((filePath, index) => ({
      id: `image-${index}`,
      slug: `image-${index}`,
      filePath,
      width: 1280,
      height: 720,
    })),
    breadcrumb: [],
  });

  const itemList = graph["@graph"].find((node) => node["@type"] === "ItemList");
  expect(itemList, "ItemList absent du graphe hub").toBeDefined();
  const elements = itemList?.["itemListElement"] as
    Array<{ item: { contentUrl: string } }> | undefined;
  return (elements ?? []).map((element) => element.item.contentUrl);
}

describe("hub galerie — contentUrl dérivé de filePath (G0)", () => {
  it("utilise tel quel un filePath d'upload admin /image-bank/<uuid>/…", () => {
    const uuid = "3f1c2b4a-5d6e-4f70-8a9b-0c1d2e3f4a5b";
    expect(contentUrls([`/image-bank/${uuid}/image-lg.webp`])).toEqual([
      `${SITE_URL}/image-bank/${uuid}/image-lg.webp`,
    ]);
  });

  it("absolutise un filePath seedé relatif (images/x.webp)", () => {
    expect(contentUrls(["images/x.webp"])).toEqual([`${SITE_URL}/images/x.webp`]);
  });
});
