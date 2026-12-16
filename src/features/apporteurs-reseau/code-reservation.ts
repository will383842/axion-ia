import { randomBytes } from "node:crypto";

/**
 * Code court du lien de réservation personnel d'une déclaration (`/rdv/<code>`).
 *
 * Aléatoire (40 bits tirés au hasard), jamais dérivé de l'id, du nom, de l'e-mail ni d'une date : le lien
 * ne révèle rien de la personne présentée. Alphabet Crockford en minuscules (sans i, l, o, u), comme le code
 * de la carte de visite (`carte-code.ts`) ; lu SANS tenir compte de la casse.
 * Module pur : atteint par le worker (rapprochement), aucun `server-only`, aucune base.
 */
export const ALPHABET_RESERVATION = "0123456789abcdefghjkmnpqrstvwxyz";
export const LONGUEUR_CODE_RESERVATION = 8;
/** Préfixe de l'emplacement `depuis` : `decl-<code>` (minuscules, chiffres, tirets : voir `lireDepuis`). */
export const PREFIXE_DEPUIS_DECLARATION = "decl-";
const FORME = /^[0-9a-hjkmnp-tv-z]{8}$/;

/** 8 signes de 5 bits : `& 31` sur un octet n'a aucun biais (256 = 8 × 32). */
export function nouveauCodeReservation(): string {
  let code = "";
  for (const o of randomBytes(LONGUEUR_CODE_RESERVATION)) code += ALPHABET_RESERVATION[o & 31];
  return code;
}

/** Minuscules, 8 signes de l'alphabet ; tout autre texte → `null`. Insensible à la casse. */
export function normaliserCodeReservation(texte: unknown): string | null {
  if (typeof texte !== "string") return null;
  const t = texte.trim().toLowerCase();
  return FORME.test(t) ? t : null;
}

/** L'emplacement `depuis` d'un code : `decl-<code>`. */
export function depuisDeclaration(code: string): string {
  return `${PREFIXE_DEPUIS_DECLARATION}${code}`;
}

/** Le code porté par un `utm_term` / `depuis` (`decl-<code>`, casse ignorée) ; `null` sinon. */
export function codeDepuisEmplacement(valeur: unknown): string | null {
  if (typeof valeur !== "string") return null;
  const v = valeur.trim().toLowerCase();
  if (!v.startsWith(PREFIXE_DEPUIS_DECLARATION)) return null;
  return normaliserCodeReservation(v.slice(PREFIXE_DEPUIS_DECLARATION.length));
}
