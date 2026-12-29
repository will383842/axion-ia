// Saisie de la liste de titres : découpage, tolérance d'enregistrement, empreinte.

import { createHash } from "node:crypto";

export const LIGNES_MAX = 200;
export const CARACTERES_MAX_PAR_LIGNE = 200;

// Puce ou numéro de liste en tête (« - », « • », « 1. », « 1) ») : jamais un nombre du titre.
const PUCE = /^(?:[-*•–]|\d{1,3}[.)])\s+/;

/** Un titre par ligne : espaces resserrés, lignes vides, puces et numéros de début retirés. */
export function decouperTitres(texte: string): string[] {
  return texte
    .split(/\r\n|\r|\n/)
    .map((l) => l.replace(/\s+/g, " ").trim().replace(PUCE, "").trim())
    .filter((l) => l !== "" && !/^[-*•–]$/.test(l));
}

/** `null` = enregistrable (même imparfaite). */
export function listeTropLongue(titres: ReadonlyArray<string>): string | null {
  if (titres.length > LIGNES_MAX) {
    return `Liste trop longue : ${LIGNES_MAX} lignes au plus. Rien n'a été enregistré.`;
  }
  if (titres.some((t) => t.length > CARACTERES_MAX_PAR_LIGNE)) {
    return `Liste trop longue : ${CARACTERES_MAX_PAR_LIGNE} caractères par ligne au plus. Rien n'a été enregistré.`;
  }
  return null;
}

/** Empreinte courte de la liste montrée à l'écran : un autre onglet l'a-t-il changée ? */
export function empreinteTitres(titres: ReadonlyArray<string>): string {
  return createHash("sha256").update(JSON.stringify(titres)).digest("hex").slice(0, 16);
}
