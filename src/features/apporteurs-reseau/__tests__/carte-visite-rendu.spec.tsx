// @vitest-environment node
// Rendu réel : couleur dominante du recto par palette, et QR du verso décodable (jsQR) sur le PNG à 300 dpi.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import jsQR from "jsqr";
import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { modeleCarte } from "../carte-visite";
import { rendreCartePdf } from "../carte-visite-pdf";

const URL_QR = "https://axion-ia.com/c/abcdefghjk";
const dispo = spawnSync("pdftoppm", ["-v"]).error === undefined;

async function rasteriser(pdf: Buffer, page: 1 | 2, dpi: number) {
  const dir = mkdtempSync(join(tmpdir(), "carte-"));
  try {
    writeFileSync(join(dir, "c.pdf"), pdf);
    execFileSync("pdftoppm", [
      "-r",
      String(dpi),
      "-f",
      String(page),
      "-l",
      String(page),
      "-png",
      "-singlefile",
      join(dir, "c.pdf"),
      join(dir, "p"),
    ]);
    const { data, info } = await sharp(readFileSync(join(dir, "p.png")))
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    return { data, w: info.width, h: info.height };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Teinte dominante (degrés) du fond sombre du recto (pixels saturés de luminosité 0,1 à 0,5), pondérée par la saturation. */
function teinteDominante(data: Buffer): number {
  const classes = new Array<number>(36).fill(0);
  for (let i = 0; i < data.length; i += 4) {
    const r = (data[i] ?? 0) / 255,
      g = (data[i + 1] ?? 0) / 255,
      b = (data[i + 2] ?? 0) / 255;
    const max = Math.max(r, g, b),
      min = Math.min(r, g, b),
      d = max - min;
    if (max < 0.1 || max > 0.5 || d / max < 0.25) continue;
    let t = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    t = (t * 60 + 360) % 360;
    const k = Math.floor(t / 10);
    classes[k] = (classes[k] ?? 0) + d / max;
  }
  return classes.indexOf(Math.max(...classes)) * 10 + 5;
}

const pers = { prenom: "Lea", nom: "Marchand", telephone: "0612345678", email: "lea@exemple.test" };
const modele = (palette: "collaboratrice" | "collaborateur" | "neutre") =>
  modeleCarte(pers, {
    palette,
    accord: palette === "collaboratrice" ? "f" : "m",
    pageEnLigne: true,
    urlQr: URL_QR,
  });

describe.skipIf(!dispo)("rendu réel de la carte", () => {
  it.each([
    ["collaboratrice", 270, 350],
    ["collaborateur", 70, 170],
    ["neutre", 0, 50],
  ] as const)("recto %s : teinte dominante dans la plage de la palette", async (cle, min, max) => {
    const { data } = await rasteriser(await rendreCartePdf(modele(cle), "recto"), 1, 60);
    const t = teinteDominante(data);
    expect(t).toBeGreaterThanOrEqual(min);
    expect(t).toBeLessThanOrEqual(max);
  });
  it("les trois palettes donnent trois rectos différents", async () => {
    const teintes = new Set<number>();
    for (const cle of ["collaboratrice", "collaborateur", "neutre"] as const)
      teintes.add(
        teinteDominante((await rasteriser(await rendreCartePdf(modele(cle), "recto"), 1, 60)).data),
      );
    expect(teintes.size).toBe(3);
  });
  it.each(["collaboratrice", "collaborateur", "neutre"] as const)(
    "verso %s : le QR décode /c/<code> à 300 dpi",
    async (cle) => {
      const { data, w, h } = await rasteriser(await rendreCartePdf(modele(cle), "verso"), 1, 300);
      const r = jsQR(new Uint8ClampedArray(data), w, h);
      expect(r?.data).toBe(URL_QR);
      // côté du QR mesuré sur le rendu (motifs de repérage) : au moins 20 mm
      const L = r!.location;
      const cotePx = Math.hypot(
        L.topRightCorner.x - L.topLeftCorner.x,
        L.topRightCorner.y - L.topLeftCorner.y,
      );
      expect((cotePx / 300) * 25.4).toBeGreaterThanOrEqual(20);
    },
  );
  it("verso : le QR reste décodable réduit à ~150 dpi (scan moins parfait)", async () => {
    const { data, w, h } = await rasteriser(
      await rendreCartePdf(modele("neutre"), "verso"),
      1,
      150,
    );
    const r = jsQR(new Uint8ClampedArray(data), w, h);
    expect(r?.data).toBe(URL_QR);
  });
});
