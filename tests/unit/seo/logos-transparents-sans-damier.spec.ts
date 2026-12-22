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

/** Logos carrés, logo.* et logo-icon : détourés depuis l'original, le dessin n'est pas refait. */
const DETOURES: Record<string, [number, number]> = {
  "logo.png": [400, 225],
  "logo.webp": [400, 225],
  "logo-icon.webp": [256, 256],
};
for (const [base, cote] of [
  ["axion-ia-icone-app-fond-creme", 1254],
  ["axion-ia-icone-app-fond-creme-500px", 500],
  ["axion-ia-logo-icone-carre-sans-fond-haute-definition", 1254],
  ["axion-ia-logo-icone-carre-sans-fond-500px-reseaux-sociaux", 500],
] as const) {
  DETOURES[`${base}.webp`] = [cote, cote];
  DETOURES[`${base}.avif`] = [cote, cote];
  DETOURES[`${base}-thumb.webp`] = [400, 400];
}

describe("logos détourés : plus de damier hors du cadre", () => {
  it.each(Object.entries(DETOURES))("%s", async (f, taille) => {
    const { data, info } = await pixels(f);
    expect([info.width, info.height]).toEqual(taille);
    const px = (x: number, y: number) => {
      const i = (y * info.width + x) * 4;
      return [data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0, data[i + 3] ?? 0] as const;
    };
    let bordOpaque = 0;
    let lisereClair = 0;
    let trous = 0;
    for (let y = 0; y < info.height; y++) {
      // En partant de chaque côté : transparent, puis bord orange, puis dessin opaque.
      const ligne = Array.from({ length: info.width }, (_, x) => px(x, y));
      if (Math.max(ligne[0]![3], ligne[info.width - 1]![3]) > 0) bordOpaque++;
      const plein = (p: readonly number[]) => p[3]! >= 250;
      const debut = ligne.findIndex(plein);
      if (debut < 0) continue;
      const fin = ligne.findLastIndex(plein);
      if (ligne.slice(debut, fin + 1).some((p) => p[3] < 128)) trous++;
      for (const p of [...ligne.slice(0, debut), ...ligne.slice(fin + 1)]) {
        // Un bord à demi transparent resté gris ou blanc ferait un liseré sur fond foncé.
        if (p[3] > 25 && p[0] - p[2] < 90) lisereClair++;
      }
    }
    expect({ bordOpaque, lisereClair, trous }).toEqual({ bordOpaque: 0, lisereClair: 0, trous: 0 });
    // Dans le cadre, au-dessus du nom : clair et opaque.
    const dedans = px(Math.round(info.width / 2), Math.round(info.height * 0.2));
    expect(Math.min(...dedans)).toBeGreaterThan(240);
  });
});
