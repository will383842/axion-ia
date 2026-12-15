/**
 * Photos de la banque de la marque, préparées pour Satori (JPEG, 900 px au plus) et gardées en
 * mémoire. Seuls les chemins qui passent `SCHEMAS` (racines `/images/axion-ia-` et `/illustrations/`)
 * arrivent ici ; on vérifie aussi que le fichier reste sous `public/`.
 */
import { readFile } from "node:fs/promises";
import { join, resolve, sep } from "node:path";

import sharp from "sharp";

const memoire = new Map<string, string>();
const PUBLIC = () => resolve(process.cwd(), "public");

export async function chargerPhoto(src: string): Promise<string> {
  const connue = memoire.get(src);
  if (connue) return connue;
  const fichier = resolve(join(PUBLIC(), src));
  if (!fichier.startsWith(PUBLIC() + sep)) throw new Error(`Photo hors de public/ : ${src}`);
  const octets = await readFile(fichier);
  const jpeg = await sharp(octets)
    .resize({ width: 900, height: 900, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 82 })
    .toBuffer();
  // Seul un succès est mémorisé : un échec se retente au prochain appel.
  const uri = `data:image/jpeg;base64,${jpeg.toString("base64")}`;
  memoire.set(src, uri);
  return uri;
}
