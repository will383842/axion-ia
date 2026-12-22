// @vitest-environment node
/**
 * Un logo « transparent » l'est vraiment, un logo « fond blanc » aussi : aucun damier gris dessiné dans
 * le fichier (22/12/2026). Les quatre logos refaits viennent du SVG officiel `axion-ia-logo-vectoriel-couleur.svg`.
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

const BLANC = "axion-ia-logo-horizontal-fond-blanc";
describe("logos « fond blanc » : un vrai blanc, sans damier", () => {
  it.each([
    [`${BLANC}.webp`, 1672, 941],
    [`${BLANC}.avif`, 1672, 941],
    [`${BLANC}-thumb.webp`, 400, 225],
    [`${BLANC}-500px.webp`, 500, 281],
    [`${BLANC}-500px.avif`, 500, 281],
    [`${BLANC}-500px-thumb.webp`, 400, 225],
  ])("%s", async (f, largeur, hauteur) => {
    const { data, info } = await pixels(f);
    expect([info.width, info.height]).toEqual([largeur, hauteur]);
    // Au-dessus et au-dessous de la pastille : blanc pur (254 toléré, arrondi de l'AVIF), opaque.
    let min = 255;
    for (let y = 0; y < hauteur; y++) {
      if (y > hauteur * 0.1 && y < hauteur * 0.87) continue;
      for (let i = y * largeur * 4; i < (y + 1) * largeur * 4; i++) min = Math.min(min, data[i]!);
    }
    expect(min).toBeGreaterThanOrEqual(f.endsWith(".avif") ? 254 : 255);
    // Le logo est bien là : l'orange officiel (#F03000) et le noir du SVG.
    let orange = 0;
    let noir = 0;
    for (let i = 0; i < data.length; i += 4) {
      const [r, v, b] = [data[i]!, data[i + 1]!, data[i + 2]!];
      if (Math.abs(r - 240) < 12 && Math.abs(v - 48) < 12 && b < 16) orange++;
      if (r < 12 && v < 12 && b < 12) noir++;
    }
    expect(orange / (largeur * hauteur)).toBeGreaterThan(0.05);
    expect(noir / (largeur * hauteur)).toBeGreaterThan(0.02);
  });
});
