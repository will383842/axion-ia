// Lecture de l'extrait chiffré d'un e-mail envoyé depuis Zoho (2026-12). Colonne chiffrée par
// `encryptPii` (champ de messagerie, pas une parole du circuit) : le déchiffrement vit ici, hors du
// module d'export, pour que `rgpd-dossier-client.ts` n'appelle jamais `decryptPii`.

import { decryptPii, PII_DECRYPT_PLACEHOLDER } from "@/lib/pii-crypto";

/** L'extrait en clair, ou `null` (absent, effacé, illisible). `illisible` dit qu'il fallait le lire. */
export function lireExtraitChiffre(chiffre: string | null): {
  extrait: string | null;
  illisible: boolean;
} {
  if (!chiffre) return { extrait: null, illisible: false };
  try {
    const clair = decryptPii(chiffre);
    return clair === PII_DECRYPT_PLACEHOLDER
      ? { extrait: null, illisible: true }
      : { extrait: clair, illisible: false };
  } catch {
    return { extrait: null, illisible: true };
  }
}
