/**
 * Mesure de la durée de `imageImportService.importImage` sur une image d'épingle synthétique
 * (plan infographies § 2.2 : « porte AVANT S-2 », seuil 6 s au 95ᵉ centile face au délai de 10 s
 * du client du Studio).
 *
 * PNG 1000×1500 BRUITÉ (le bruit empêche la compression de tricher), 10 imports, dossier jetable.
 * Usage : `pnpm exec tsx scripts/epingles/mesurer-import.mts` — rien n'est écrit hors du dossier
 * temporaire créé ici, qui est supprimé en sortie. Aucun secret, aucune vraie image.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir, cpus } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import sharp from "sharp";

const dossier = mkdtempSync(join(tmpdir(), "mesure-import-"));
process.env.IMAGE_BANK_STORAGE_PATH = dossier;
(process.env as Record<string, string>).NODE_ENV = "production";

const { imageImportService } =
  await import("../../src/server/image-bank/services/image-import.service");

const L = 1000;
const H = 1500;
const bruit = randomBytes(L * H * 3);
const png = await sharp(bruit, { raw: { width: L, height: H, channels: 3 } })
  .png()
  .toBuffer();

const N = 10;
const durees: number[] = [];
try {
  for (let i = 0; i < N; i++) {
    const t = performance.now();
    await imageImportService.importImage({
      buffer: png,
      mimetype: "image/png",
      originalFilename: "synthetique.png",
    });
    durees.push(performance.now() - t);
  }
} finally {
  rmSync(dossier, { recursive: true, force: true });
}

const tri = [...durees].sort((a, b) => a - b);
const centile = (p: number) =>
  tri[Math.min(tri.length - 1, Math.ceil((p / 100) * tri.length) - 1)]!;
const ms = (x: number) => `${Math.round(x)} ms`;
console.log(
  JSON.stringify(
    {
      image: `PNG ${L}x${H} bruité, ${(png.byteLength / 1024).toFixed(0)} Kio`,
      imports: N,
      cpus: cpus().length,
      p50: ms(centile(50)),
      p95: ms(centile(95)),
      min: ms(tri[0]!),
      max: ms(tri[tri.length - 1]!),
      seuilPlan: "6000 ms au p95",
      sousLeSeuil: centile(95) < 6000,
    },
    null,
    2,
  ),
);
