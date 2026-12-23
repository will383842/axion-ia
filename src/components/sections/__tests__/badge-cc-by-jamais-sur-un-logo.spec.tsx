// @vitest-environment node
/** Le badge « CC BY 4.0 » des vignettes : ni logo, ni photo du fondateur, ni image réservée. */
import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GrilleImages2027 } from "@/app/[locale]/galerie/_v2027/commun";
import { GalleryGrid } from "@/components/galerie/GalleryGrid";
import { PressImageCarousel } from "../PressImageCarousel";

const image = (module: string, licenseType: string, slug = "x") =>
  ({
    id: `${module}-${licenseType}`,
    module,
    licenseType,
    filePath: "images/x.webp",
    lqipDataUri: null,
    slug,
    translations: [{ slug: "x", title: "Visuel", alt: "Visuel" }],
  }) as unknown as ComponentProps<typeof GalleryGrid>["images"][number];

describe.each([
  ["carrousel presse", (i) => <PressImageCarousel images={[i]} locale="fr" />],
  ["grille compacte", (i) => <GalleryGrid images={[i]} locale="fr" variant="compact" />],
  ["grille 2027", (i) => <GrilleImages2027 images={[i]} />],
] as Array<[string, (i: ReturnType<typeof image>) => React.ReactElement]>)("%s", (_n, vue) => {
  it("badge sur une image libre seulement", () => {
    expect(renderToStaticMarkup(vue(image("audits", "cc-by-4.0")))).toContain("CC BY");
    expect(renderToStaticMarkup(vue(image("logo", "cc-by-4.0")))).not.toContain("CC BY");
    const fondateur = image("audits", "cc-by-4.0", "axion-ia-williams-jullin-reunion-dirigeant");
    expect(renderToStaticMarkup(vue(fondateur))).not.toContain("CC BY");
    expect(renderToStaticMarkup(vue(image("presse", "all-rights-reserved")))).not.toContain(
      "CC BY",
    );
  });
});
