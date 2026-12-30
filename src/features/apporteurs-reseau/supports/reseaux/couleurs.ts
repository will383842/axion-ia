/**
 * Les trois jeux de couleurs de la charte (§ 5.1) qu'une personne peut choisir pour ses images. Ils sont nommés
 * par leurs couleurs, jamais par un genre. Le choix ne change QUE les couleurs : jamais un mot.
 */
import type { PersonneKit } from "./types";

export const CHOIX_COULEURS = [
  { cle: "brique", nom: "Brique et safran", palette: "defaut" },
  { cle: "prune", nom: "Prune et or", palette: "collaboratrice" },
  { cle: "vert", nom: "Vert et anis", palette: "collaborateur" },
] as const satisfies readonly { cle: string; nom: string; palette: PersonneKit["palette"] }[];

export type CleCouleurs = (typeof CHOIX_COULEURS)[number]["cle"];

/** La valeur de `?couleurs=`, ou `null` (absente ou inconnue : les couleurs de sa page). */
export function lireCouleurs(brut: unknown): CleCouleurs | null {
  return CHOIX_COULEURS.find((c) => c.cle === brut)?.cle ?? null;
}

/** La personne avec les couleurs choisies ; inchangée sans choix. */
export function avecCouleurs(p: PersonneKit, cle: CleCouleurs | null): PersonneKit {
  const choix = CHOIX_COULEURS.find((c) => c.cle === cle);
  return choix ? { ...p, couleurs: choix.palette } : p;
}
