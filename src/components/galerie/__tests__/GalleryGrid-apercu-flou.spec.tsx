// @vitest-environment node
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children?: unknown }) => (
    <a href={href}>{children as never}</a>
  ),
}));
vi.mock("next/image", () => ({
  default: ({ alt, blurDataURL, placeholder }: Record<string, string | undefined>) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt={alt} data-blur={blurDataURL} data-placeholder={placeholder} />
  ),
}));

import { GalleryGrid } from "../GalleryGrid";

const img = {
  id: "i1",
  filePath: "images/x.webp",
  module: "audits",
  lqipDataUri: "data:image/jpeg;base64,AAAA",
  fileHash: null,
  updatedAt: new Date(0),
  translations: [{ slug: "s", title: "Titre", alt: "Alt" }],
} as never;

describe("GalleryGrid : aperçu flou (H7b)", () => {
  it("vignettes de section du hub : pas de base64 dans le HTML, lien conservé", () => {
    const html = renderToStaticMarkup(<GalleryGrid images={[img]} locale="fr" variant="section" />);
    expect(html).not.toContain("base64");
    expect(html).toContain('href="/fr/galerie/s"');
  });

  it("grille paginée (variante par défaut) : aperçu flou conservé", () => {
    const html = renderToStaticMarkup(<GalleryGrid images={[img]} locale="fr" />);
    expect(html).toContain("data:image/jpeg;base64,AAAA");
  });
});
