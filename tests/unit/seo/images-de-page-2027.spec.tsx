// @vitest-environment node
//
// Une image par page d'offre : fichier présent, dimensions vraies, légende et textes dans les règles, image
// différée, `ImageObject` sans licence ni titulaire, jamais principale.
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { ImageDeLaPage } from "@/components/images-de-page/ImageDeLaPage";
import { IMAGES_DE_PAGE, srcImageDePage } from "@/content/images-de-page-2027";

describe("images de page 2027", () => {
  it("une seule image par page, jamais deux fois la même", () => {
    expect(new Set(IMAGES_DE_PAGE.map((i) => i.chemin)).size).toBe(IMAGES_DE_PAGE.length);
    expect(new Set(IMAGES_DE_PAGE.map((i) => i.slug)).size).toBe(IMAGES_DE_PAGE.length);
  });

  it.each(IMAGES_DE_PAGE.map((i) => [i.chemin, i] as const))("%s", async (chemin, image) => {
    const reel = await sharp(join(process.cwd(), "public", srcImageDePage(image))).metadata();
    expect([reel.width, reel.height]).toEqual([image.largeur, image.hauteur]);
    expect(`${image.alt} ${image.legende}`).not.toMatch(/réseau|Qualiopi|€|\bprix\b|!/i);
    const html = renderToStaticMarkup(<ImageDeLaPage chemin={chemin} />);
    expect(html).toContain('loading="lazy"');
    expect(html).toContain(`width="${image.largeur}" height="${image.hauteur}"`);
    expect(html).toContain("text-[16px]");
    const json = /<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/.exec(html)![1]!;
    expect(json).toContain('"representativeOfPage":false');
    expect(json).toContain('"creditText":"Axion-IA.com"');
    expect(json).not.toMatch(/"license"|acquireLicensePage|copyrightHolder|copyrightNotice/);
  });
});
