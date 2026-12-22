// @vitest-environment node
/**
 * Un logo « transparent » l'est vraiment : aucun damier gris dessiné dans le fichier (22/12/2026).
 * Les deux logos refaits viennent du SVG officiel `axion-ia-logo-vectoriel-couleur.svg`.
 */
import { readdirSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";

const DOSSIER = join(process.cwd(), "public", "images");
const HAUTE = "axion-ia-logo-blanc-fond-transparent-haute-resolution-site-web";
const COMPACT = "axion-ia-logo-blanc-transparent-500px-email-web-compact";
const TAILLES: Record<string, [number, number]> = {
  [`${HAUTE}.webp`]: [1600, 900],
  [`${HAUTE}.avif`]: [1600, 900],
  [`${HAUTE}-thumb.webp`]: [400, 225],
  [`${COMPACT}.webp`]: [500, 281],
  [`${COMPACT}.avif`]: [500, 281],
  [`${COMPACT}-thumb.webp`]: [400, 225],
};

const pixels = (f: string) =>
  sharp(join(DOSSIER, f)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });

describe("logos transparents", () => {
  const logos = readdirSync(DOSSIER).filter((f) =>
    /(logo|icone)-.*transparent.*\.(webp|avif)$/.test(f),
  );

  it("les 6 fichiers refaits sont contrôlés", () => {
    expect(logos).toEqual(expect.arrayContaining(Object.keys(TAILLES)));
  });

  it.each(logos)("%s : le bord de l'image est transparent", async (f) => {
    const { data, info } = await pixels(f);
    let opaques = 0;
    for (let x = 0; x < info.width; x++) {
      for (const y of [0, info.height - 1]) {
        if ((data[(y * info.width + x) * 4 + 3] ?? 255) > 8) opaques++;
      }
    }
    expect(opaques).toBe(0);
  });

  it.each(Object.entries(TAILLES))("%s : dimensions gardées, pastille blanche", async (f, t) => {
    const { data, info } = await pixels(f);
    expect([info.width, info.height]).toEqual(t);
    // Dans la pastille, au-dessus du nom : blanc et opaque (lisible sur fond sombre).
    const i = (Math.round(info.height * 0.2) * info.width + Math.round(info.width / 2)) * 4;
    expect(Math.min(...data.subarray(i, i + 4))).toBeGreaterThan(250);
  });
});
