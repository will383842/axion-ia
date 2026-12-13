/**
 * C2 : écrit, pour 3 photos, les variantes 1024 et 640 AVEC logo Axion-IA.com, à montrer avant
 * d'allumer `equipe.logo_photo`. N'écrit rien en base ni dans le dossier des photos publiées.
 *
 *   NODE_OPTIONS=--conditions=react-server pnpm tsx scripts/equipe/apercu-logo-photo.ts <photo1> <photo2> <photo3>
 *
 * Sortie : `./apercu-logo/photo<N>-p1024-l.webp` et `photo<N>-p640-l.webp` (portrait 4:5).
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import sharp from "sharp";

import { composerLogo } from "../../src/server/equipe/photo-variantes";

const SORTIE = "./apercu-logo";
const LARGEURS = [1024, 640] as const;

async function main(): Promise<void> {
  const fichiers = process.argv.slice(2);
  if (fichiers.length !== 3) {
    console.error("Usage : apercu-logo-photo.ts <photo1> <photo2> <photo3>");
    process.exit(1);
  }
  await mkdir(SORTIE, { recursive: true });
  for (const [i, fichier] of fichiers.entries()) {
    const original = await readFile(fichier);
    for (const largeur of LARGEURS) {
      const hauteur = Math.round((largeur * 5) / 4);
      const base = await sharp(original)
        .rotate()
        .resize(largeur, hauteur, { fit: "cover", position: "attention" })
        .toBuffer();
      const avecLogo = await composerLogo(base, largeur, hauteur);
      const sortie = join(SORTIE, `photo${i + 1}-p${largeur}-l.webp`);
      await writeFile(sortie, await sharp(avecLogo).webp({ quality: 82 }).toBuffer());
      console.log(`écrit ${sortie}`);
    }
  }
}

main().catch((e) => {
  console.error("[apercu-logo] échec", (e as Error).message);
  process.exit(1);
});
