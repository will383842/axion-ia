// @vitest-environment node
import sharp from "sharp";
import { describe, expect, it } from "vitest";

import {
  FOND_CLAIR,
  FOND_SOMBRE,
  POIDS_MAX,
  rendreCartePartage,
} from "../services/carte-partage.service";

type Rvb = { r: number; g: number; b: number };
const VERT = { r: 0, g: 160, b: 60 };

/** Image unie dont les quatre coins sont verts : un seul coin perdu, et l'image a été coupée. */
async function quatreCoins(l: number, h: number, fond: Rvb): Promise<Buffer> {
  const c = Math.round(Math.min(l, h) / 6);
  const coin = await sharp({ create: { width: c, height: c, channels: 3, background: VERT } })
    .png()
    .toBuffer();
  return sharp({ create: { width: l, height: h, channels: 3, background: fond } })
    .composite(
      [
        [0, 0],
        [l - c, 0],
        [0, h - c],
        [l - c, h - c],
      ].map(([left, top]) => ({ input: coin, left: left as number, top: top as number })),
    )
    .png()
    .toBuffer();
}

async function pixel(jpeg: Buffer, x: number, y: number): Promise<Rvb> {
  const { data, info } = await sharp(jpeg).raw().toBuffer({ resolveWithObject: true });
  const i = (y * info.width + x) * info.channels;
  return { r: data[i] ?? 0, g: data[i + 1] ?? 0, b: data[i + 2] ?? 0 };
}

function proche(a: Rvb, b: Rvb): void {
  for (const k of ["r", "g", "b"] as const) expect(Math.abs(a[k] - b[k]), k).toBeLessThan(12);
}

const CLAIR = { r: 240, g: 230, b: 220 };

describe("carte de partage", () => {
  it.each([
    ["carré", 1080, 1080],
    ["affiche", 900, 1600],
    ["3:2", 1536, 1024],
    ["16:9", 1920, 1080],
    ["bandeau", 1600, 608],
    ["petit logo", 500, 500],
  ])("%s : 1200 × 630, les quatre coins de l'image sont là", async (_, l, h) => {
    const jpeg = await rendreCartePartage(await quatreCoins(l, h, CLAIR));
    const m = await sharp(jpeg).metadata();
    expect([m.format, m.width, m.height]).toEqual(["jpeg", 1200, 630]);
    expect(jpeg.length).toBeLessThanOrEqual(POIDS_MAX);

    const e = Math.min(1200 / l, 630 / h);
    const [w, haut] = [Math.round(l * e), Math.round(h * e)];
    const [x0, y0] = [Math.round((1200 - w) / 2), Math.round((630 - haut) / 2)];
    for (const [x, y] of [
      [x0 + 12, y0 + 12],
      [x0 + w - 13, y0 + 12],
      [x0 + 12, y0 + haut - 13],
      [x0 + w - 13, y0 + haut - 13],
    ] as const) {
      proche(await pixel(jpeg, x, y), VERT);
    }
  });

  it("marges ivoire autour d'une image claire, mocha autour d'une image sombre", async () => {
    const uni = (background: Rvb) =>
      sharp({ create: { width: 600, height: 600, channels: 3, background } })
        .png()
        .toBuffer();
    proche(await pixel(await rendreCartePartage(await uni(CLAIR)), 5, 300), FOND_CLAIR);
    const sombre = await uni({ r: 20, g: 18, b: 16 });
    proche(await pixel(await rendreCartePartage(sombre), 5, 300), FOND_SOMBRE);
  });

  it("logo détouré : le fond s'oppose au dessin (texte blanc sur mocha, texte noir sur ivoire)", async () => {
    const logo = (c: Rvb) =>
      sharp({ create: { width: 600, height: 600, channels: 4, background: { ...c, alpha: 0 } } })
        .composite([{ input: { create: { width: 300, height: 200, channels: 3, background: c } } }])
        .png()
        .toBuffer();
    const blanc = await rendreCartePartage(await logo({ r: 255, g: 255, b: 255 }));
    proche(await pixel(blanc, 5, 5), FOND_SOMBRE);
    const noir = await rendreCartePartage(await logo({ r: 10, g: 10, b: 10 }));
    proche(await pixel(noir, 5, 5), FOND_CLAIR);
  });

  it("image très détaillée : le poids reste sous la limite", async () => {
    const bruit = await sharp({
      create: {
        width: 1200,
        height: 800,
        channels: 3,
        background: "#888",
        noise: { type: "gaussian", mean: 128, sigma: 25 },
      },
    })
      .png()
      .toBuffer();
    expect((await rendreCartePartage(bruit)).length).toBeLessThanOrEqual(POIDS_MAX);
  });
});
