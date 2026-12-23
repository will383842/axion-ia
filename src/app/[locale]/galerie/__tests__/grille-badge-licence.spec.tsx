// @vitest-environment node
/** Lot 2 — le badge « CC BY » n'est posé que sur une image ni logo ni sous droits réservés. */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children?: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ alt, src }: { alt: string; src: string }) => <img alt={alt} src={src} />,
}));

import { GrilleImages2027, type ImageGalerie } from "../_v2027/commun";

function image(slug: string, extra: Record<string, unknown> = {}): ImageGalerie {
  return {
    id: `id-${slug}`,
    filePath: `images/${slug}.webp`,
    module: "proposition",
    licenseType: "CC BY 4.0",
    translations: [{ slug, title: `Titre ${slug}`, alt: `Alt ${slug}` }],
    ...extra,
  } as unknown as ImageGalerie;
}

const rendu = (img: ImageGalerie) => renderToStaticMarkup(<GrilleImages2027 images={[img]} />);

describe("badge de licence de la grille 2027", () => {
  it("image cc-by-4.0 : « CC BY » affiché", () => {
    expect(rendu(image("a", { licenseType: "cc-by-4.0" }))).toContain("CC BY");
  });
  it("image sous droits réservés : aucun « CC BY »", () => {
    expect(rendu(image("b", { licenseType: "all-rights-reserved" }))).not.toContain("CC BY");
  });
  it("logo : aucun « CC BY »", () => {
    expect(rendu(image("c", { module: "logo" }))).not.toContain("CC BY");
  });
});
