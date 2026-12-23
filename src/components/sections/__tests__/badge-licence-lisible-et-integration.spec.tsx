// @vitest-environment node
/** Vignettes presse : texte lisible (≥ 16 px au téléphone, ≥ 14 px au-delà) ; code d'intégration : licence réelle. */
import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { codeIntegration } from "@/components/galerie/EmbedCodeButton";
import { GalleryGrid } from "@/components/galerie/GalleryGrid";
import { PressImageCarousel } from "../PressImageCarousel";

const image = {
  id: "a",
  module: "audits",
  licenseType: "cc-by-4.0",
  filePath: "images/x.webp",
  lqipDataUri: null,
  slug: "x",
  translations: [{ slug: "x", title: "Titre du visuel", alt: "Visuel" }],
} as unknown as ComponentProps<typeof PressImageCarousel>["images"][number];

const classesDe = (html: string, texte: string) =>
  new RegExp(`class="([^"]*)"[^>]*>${texte}<`).exec(html)?.[1]?.split(" ") ?? [];

describe("taille du texte des vignettes", () => {
  it.each(["CC BY 4.0", "Titre du visuel"])("carrousel presse : « %s »", (texte) => {
    const classes = classesDe(
      renderToStaticMarkup(<PressImageCarousel images={[image]} locale="fr" />),
      texte,
    );
    expect(classes).toEqual(expect.arrayContaining(["text-base", "md:text-sm"]));
  });

  it("badge de la grille compacte", () => {
    const html = renderToStaticMarkup(
      <GalleryGrid images={[image]} locale="fr" variant="compact" />,
    );
    expect(classesDe(html, "CC BY 4.0")).toEqual(
      expect.arrayContaining(["text-base", "md:text-sm"]),
    );
  });
});

describe("code d'intégration", () => {
  const code = (slug: string, module: string, licenseType: string) =>
    codeIntegration({
      imageUrl: "https://x/i.webp",
      pageUrl: "https://x/p",
      alt: "a",
      image: { slug, module, licenseType },
    });

  it("CC BY sur une image libre seulement", () => {
    expect(code("x", "audits", "cc-by-4.0")).toContain("CC BY 4.0");
    for (const autre of [
      code("x", "logo", "cc-by-4.0"),
      code("axion-ia-williams-jullin-reunion-dirigeant", "audits", "cc-by-4.0"),
      code("x", "presse", "all-rights-reserved"),
    ]) {
      expect(autre).not.toContain("CC BY");
      expect(autre).toContain("Tous droits réservés");
    }
  });
});
