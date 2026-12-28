import { encryptPii, isEncryptedPii } from "@/lib/pii-crypto";

/** Espaces, retours à la ligne et caractères invisibles de largeur nulle. */
const SEULEMENT_VIDE = /^[\s\u200b-\u200d\u2060\ufeff]*$/;

/**
 * Nom, objet ou extrait d'un e-mail reçu, prêt pour `emails_non_ranges` : chiffré, ou `null` s'il est vide.
 * `encryptPii("")` rend "", que la base refuse (CHECK « jamais en clair ») : un e-mail sans objet ne
 * s'enregistrerait pas. Sans clé, `encryptPii` rend le clair : la base le refuse, et c'est voulu.
 */
export function chiffrerTexteOuNull(texte: string | null | undefined): string | null {
  if (texte == null || SEULEMENT_VIDE.test(texte)) return null;
  // `encryptPii` laisse passer un texte qui porte déjà le préfixe d'un chiffré. Ici le texte vient d'un
  // tiers : une espace en tête force le chiffrement.
  return encryptPii(isEncryptedPii(texte) ? ` ${texte}` : texte);
}
