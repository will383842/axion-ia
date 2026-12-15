/**
 * Le logo officiel (charte § 3), en data URI. Il ne se redessine JAMAIS : on embarque le fichier
 * SVG tel quel, et son empreinte SHA-256 est vérifiée à la lecture.
 *
 * Deux fichiers officiels : couleur (sur ivoire, sable, mocha, encre : sa pilule blanche le
 * protège) et blanc pour fond sombre (orange brique, photo sombre, vidéo).
 */
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export type VarianteLogo = "couleur" | "blanc";

export const FICHIERS_LOGO: Record<VarianteLogo, string> = {
  couleur: "axion-ia-logo-vectoriel-couleur.svg",
  blanc: "axion-ia-logo-vectoriel-blanc-fond-sombre.svg",
};

/** Empreintes des fichiers officiels : changer le logo = changer ces valeurs, sur décision de Will. */
export const LOGO_SHA256: Record<VarianteLogo, string> = {
  couleur: "2f351bc457ba4cc91e5dbe85d76e3a5fc336fc1eee0caab1956680c5328e9053",
  blanc: "b223446036a63349d051ab6d5afbda0730da95b2d88907b1f95b916be44c0472",
};

const memoire = new Map<VarianteLogo, Promise<string>>();

export function sha256(donnees: Buffer | string): string {
  return createHash("sha256").update(donnees).digest("hex");
}

/** Data URI du logo officiel. Refuse un fichier dont l'empreinte diffère de `LOGO_SHA256`. */
export function chargerLogo(variante: VarianteLogo = "couleur"): Promise<string> {
  let p = memoire.get(variante);
  if (!p) {
    p = readFile(join(process.cwd(), "public", "images", FICHIERS_LOGO[variante])).then(
      (octets) => {
        if (sha256(octets) !== LOGO_SHA256[variante]) {
          throw new Error(
            `Logo ${variante} : empreinte différente du fichier officiel (le logo ne se redessine pas).`,
          );
        }
        return `data:image/svg+xml;base64,${octets.toString("base64")}`;
      },
    );
    // Mémorisé seulement une fois lu : un échec n'est jamais gardé.
    void p.then(
      () => memoire.set(variante, p!),
      () => undefined,
    );
  }
  return p;
}
