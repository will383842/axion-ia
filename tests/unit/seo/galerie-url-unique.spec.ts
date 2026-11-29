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
const HUB_GRAPH = sansCommentaires(
  source("src/server/image-bank/services/image-jsonld-graph.service.ts"),
);
const HUB_PAGE = sansCommentaires(source("src/app/[locale]/galerie/page.tsx"));

describe("détail galerie — <picture> natif, pas next/image (G0)", () => {
  it("n'importe plus next/image et rend une image principale en <picture>", () => {
    expect(DETAIL, "next/image est revenu sur l'image principale").not.toMatch(
      /from\s+["']next\/image["']/,
    );
    expect(DETAIL).toContain("<picture>");
    expect(DETAIL).toContain('type="image/avif"');
    expect(DETAIL).toContain("srcSet={avifPath}");
  });

  it("garde un chargement prioritaire jamais lazy", () => {
    expect(DETAIL).toContain('fetchPriority="high"');
    expect(DETAIL).toContain('decoding="async"');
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

describe("hub galerie — contentUrl dérivé de filePath (G0)", () => {
  it("ne forge plus /images/${img.slug}", () => {
    expect(
      HUB_GRAPH,
      "le hub redéduit l'URL de l'image depuis le slug de traduction : faux " +
        "pour tout upload admin stocké sous /image-bank/{uuid}/…",
    ).not.toContain("/images/${img.slug}");
  });

  it("utilise l'URL absolue de filePath", () => {
    expect(HUB_GRAPH).toContain("absoluteUrl(SITE_URL, img.filePath)");
  });

  it("la page hub transmet filePath au graphe", () => {
    expect(
      HUB_PAGE,
      "sans filePath dans le select, le graphe ne peut pas publier le bon contentUrl",
    ).toContain("filePath: i.filePath");
  });
});
