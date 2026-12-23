/**
 * @vitest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { composerLogo, composerVarianteAvecLogo } from "../photo-variantes";

const L = 1024;
const H = 1280;
const FOND = 0x3a;

const photo = (l: number, h: number) =>
  sharp({ create: { width: l, height: h, channels: 3, background: { r: 0x3a, g: 0x6f, b: 0x8f } } })
    .png()
    .toBuffer();

/** Boîte des pixels qui ne sont plus de la couleur de la photo. */
async function boite(buf: Buffer) {
  const { data, info } = await sharp(buf).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let x0 = info.width;
  let x1 = -1;
  let y0 = info.height;
  let y1 = -1;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      const i = (y * info.width + x) * 3;
      if (Math.abs((data[i] ?? 0) - FOND) > 12) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
    }
  }
  return { x0, x1, y0, y1, l: x1 - x0 + 1, h: y1 - y0 + 1, W: info.width, H: info.height };
}

describe("composerLogo : nouveau logo rectangulaire, en bas à droite", () => {
  it("la zone en bas à droite porte le logo, large d'au moins 25 % de la photo", async () => {
    const b = await boite(await composerLogo(await photo(L, H), L, H));
    expect(b.l / L).toBeGreaterThanOrEqual(0.25);
    expect(b.l / L).toBeLessThanOrEqual(0.4);
    // bas à droite, marge de 4 % ; rien en haut ni à gauche
    expect(b.x0).toBeGreaterThan(L * 0.5);
    expect(L - 1 - b.x1).toBeGreaterThanOrEqual(Math.round(L * 0.04) - 2);
    expect(H - 1 - b.y1).toBeGreaterThanOrEqual(Math.round(L * 0.04) - 2);
    expect(b.y0).toBeGreaterThan(H * 0.8);
  });

  it("lisible en vignette : à 256 px, le logo garde plus de 60 px de large", async () => {
    const b = await boite(await composerLogo(await photo(256, 256), 256, 256));
    expect(b.l).toBeGreaterThanOrEqual(64);
  });

  it("la variante composée (webp, avif) garde le logo et le XMP", async () => {
    for (const format of ["webp", "avif"] as const) {
      const sortie = await composerVarianteAvecLogo(
        await sharp(await photo(640, 800))
          .webp({ lossless: true })
          .toBuffer(),
        640,
        format,
      );
      const meta = await sharp(sortie).metadata();
      expect(meta.format).toBe(format === "webp" ? "webp" : "heif");
      expect(meta.xmp?.toString("utf8")).toContain(
        "<photoshop:Credit>Axion-IA.com</photoshop:Credit>",
      );
      const b = await boite(sortie);
      expect(b.l / 640).toBeGreaterThanOrEqual(0.25);
    }
  });
});

describe("garde : jamais l'ancien logo rond", () => {
  const code = ["server/equipe/photo-variantes.ts", "server/equipe/photo-logo.ts"].map((f) =>
    readFileSync(join(process.cwd(), "src", f), "utf8"),
  );
  it("le code de la variante ne cite pas `logo-axion-ia.png`", () => {
    for (const c of code) expect(c).not.toContain("logo-axion-ia.png");
  });
  it("il lit le logo rectangulaire officiel", () => {
    expect(code[0]).toContain("FICHIERS_LOGO.clair");
  });
});
