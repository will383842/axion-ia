import { PII_DECRYPT_PLACEHOLDER, decryptPii } from "@/lib/pii-crypto";

/**
 * Valeur chiffrée lue pour être montrée ou envoyée : le clair, ou `null` si elle
 * est illisible (chiffré corrompu, clé absente, valeur restée chiffrée).
 * Ne lève jamais : ni `enc:…` ni le placeholder ne sortent d'ici.
 */
export function lirePii(valeur: string | null | undefined): string | null {
  try {
    const clair = decryptPii(valeur);
    if (typeof clair !== "string") return null;
    if (clair === PII_DECRYPT_PLACEHOLDER || clair.startsWith("enc:")) return null;
    return clair;
  } catch {
    return null;
  }
}
