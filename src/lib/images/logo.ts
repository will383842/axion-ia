/**
 * Le logo officiel (charte § 3), en data URI. Il ne se redessine JAMAIS : on embarque le fichier
 * PNG tel quel, et son empreinte SHA-256 est vérifiée à la lecture.
 *
 * Décision de Will (17/12/2026) : UNIQUEMENT les deux logos RECTANGLES officiels, en alternance
 * selon le fond. `clair` : texte noir sur blanc, pour les fonds clairs. `sombre` : texte
 * blanc et orange, pour les fonds sombres (toutes les cartes du système d'images sont sombres).
 * Les deux sont rognés à la pilule, au ratio 1229:521 (`RATIO_LOGO`) ; la source est dans
 * `axion-plans-prive/logos-rectangles/`.
 */
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export type VarianteLogo = "clair" | "sombre";

export const FICHIERS_LOGO: Record<VarianteLogo, string> = {
  clair: "logo-axion-ia-rectangle-clair.png",
  sombre: "logo-axion-ia-rectangle-sombre.png",
};

/** Empreintes des fichiers officiels : changer le logo = changer ces valeurs, sur décision de Will. */
export const LOGO_SHA256: Record<VarianteLogo, string> = {
  clair: "cc81a76a577ae9b04902aaa533e636edf1b7caf703ca7f8a6f0b4f13bbe4a74f",
  sombre: "bd72fb5b049519bbbfa99ccf3c7b3ca9080cb26d04e510697d1b5dcaacbf52c6",
};

const memoire = new Map<VarianteLogo, Promise<string>>();

export function sha256(donnees: Buffer | string): string {
  return createHash("sha256").update(donnees).digest("hex");
}

/** Data URI du logo officiel. Refuse un fichier dont l'empreinte diffère de `LOGO_SHA256`. */
export function chargerLogo(variante: VarianteLogo = "sombre"): Promise<string> {
  const connu = memoire.get(variante);
  if (connu) return connu;
  const p = readFile(join(process.cwd(), "public", FICHIERS_LOGO[variante])).then((octets) => {
    if (sha256(octets) !== LOGO_SHA256[variante]) {
      throw new Error(
        `Logo ${variante} : empreinte différente du fichier officiel (le logo ne se redessine pas).`,
      );
    }
    const uri = `data:image/png;base64,${octets.toString("base64")}`;
    // Seul un succès est mémorisé : un échec se retente au prochain appel.
    memoire.set(variante, Promise.resolve(uri));
    return uri;
  });
  return p;
}
