/* eslint-disable no-console -- script en ligne de commande */
/**
 * Régénère la galerie : `pnpm exec tsx src/lib/images/regenerer-galerie.ts [--ecrire]`.
 * Sans `--ecrire` : liste seulement. Écrit `<slug>.webp`, `<slug>.avif`, `<slug>-thumb.webp`
 * aux dimensions EXISTANTES (le thumb garde sa largeur d'origine). Photos exclues (`estConserve`).
 */
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

import { carteGalerie, estConserve, formatPour } from "./galerie";
import { rendreImage } from "./index";

const DOSSIER = join(process.cwd(), "public", "images");

async function main() {
  const ecrire = process.argv.includes("--ecrire");
  const slugs = (await readdir(DOSSIER))
    .filter((f) => /^axion-ia-.*\.webp$/.test(f) && !f.endsWith("-thumb.webp"))
    .map((f) => f.replace(/\.webp$/, ""))
    .sort();
  let faits = 0;
  let gardes = 0;
  for (const slug of slugs) {
    if (estConserve(slug)) {
      gardes++;
      continue;
    }
    const meta = await sharp(join(DOSSIER, `${slug}.webp`)).metadata();
    const [l, h] = [meta.width!, meta.height!];
    const c = carteGalerie(slug);
    if (!ecrire) {
      console.log(`${slug}\t${l}x${h}\t${JSON.stringify(c.donnees)}`);
      continue;
    }
    const png = Buffer.from(
      await (await rendreImage(c.role, c.donnees as never, formatPour(l, h))).arrayBuffer(),
    );
    const fond = { r: 250, g: 248, b: 243, alpha: 1 };
    const base = () => sharp(png).resize(l, h, { fit: "contain", background: fond });
    await base()
      .webp({ quality: 82 })
      .toFile(join(DOSSIER, `${slug}.webp`));
    await base()
      .avif({ quality: 55 })
      .toFile(join(DOSSIER, `${slug}.avif`));
    try {
      const t = await sharp(join(DOSSIER, `${slug}-thumb.webp`)).metadata();
      await sharp(png)
        .resize(t.width!, t.height!, { fit: "contain", background: fond })
        .webp({ quality: 78 })
        .toFile(join(DOSSIER, `${slug}-thumb.webp`));
    } catch {
      /* pas de miniature pour ce slug */
    }
    faits++;
  }
  console.log(`${faits} régénérées, ${gardes} photos gardées, ${slugs.length} slugs`);
}

void main();
