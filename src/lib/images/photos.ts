/**
 * Photos de la banque de la marque, préparées pour Satori (JPEG, 900 px au plus) et gardées en
 * mémoire. Seuls les chemins qui passent `SCHEMAS` (racines `/images/axion-ia-` et `/illustrations/`)
 * arrivent ici ; on vérifie aussi que le fichier reste sous `public/`.
 */
import { readFile } from "node:fs/promises";
import { join, resolve, sep } from "node:path";

import sharp from "sharp";

const memoire = new Map<string, Promise<string>>();
const PUBLIC = () => resolve(process.cwd(), "public");

export function chargerPhoto(src: string): Promise<string> {
  let p = memoire.get(src);
  if (!p) {
    const fichier = resolve(join(PUBLIC(), src));
    if (!fichier.startsWith(PUBLIC() + sep))
      return Promise.reject(new Error(`Photo hors de public/ : ${src}`));
    p = readFile(fichier)
      .then((octets) =>
        sharp(octets)
          .resize({ width: 900, height: 900, fit: "inside", withoutEnlargement: true })
          .jpeg({ quality: 82 })
          .toBuffer(),
      )
      .then((jpeg) => `data:image/jpeg;base64,${jpeg.toString("base64")}`);
    // Mémorisée seulement une fois lue : un échec n'est jamais gardé.
    void p.then(
      () => memoire.set(src, p!),
      () => undefined,
    );
  }
  return p;
}
