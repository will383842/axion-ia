import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: (p: { alt: string }) => <img alt={p.alt} />,
}));

import { GalleryGrid } from "../GalleryGrid";

describe("GalleryGrid — titres des cartes (G9-9)", () => {
  it("retire le suffixe de marque tronqué en base", () => {
    const image = {
      id: "1",
      filePath: "/image-bank/abc/x.webp",
      width: 800,
      height: 600,
      module: null,
      lqipDataUri: null,
      updatedAt: new Date(0),
      fileHash: null,
      translations: [{ slug: "s", title: "Formation IA pour dirigeants | Axio", alt: "a" }],
    };
    const html = renderToStaticMarkup(
      // @ts-expect-error — fixture partielle
      <GalleryGrid images={[image]} locale="fr" />,
    );
    expect(html).toContain("Formation IA pour dirigeants");
    expect(html).not.toContain("| Axio");
  });
});
