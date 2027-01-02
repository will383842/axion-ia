export interface Zone {
  x: number;
  base: number;
  largeur: number;
  corpsPt: number;
}
export interface Attendu {
  groupe: "flyers" | "catalogue";
  cle?: string;
  nom: string;
  option?: string;
  pages: number;
  page: { largeur: number; hauteur: number };
  zones: Zone[][];
  apercu?: { largeur: number; hauteur: number };
  poidsMax: number;
}
export const FOND_PERDU_MM: number;
export const POIDS_MAX_APERCU: number;
export const PAGES_CATALOGUE: number;
export const CLES_FLYERS: string[];
export const GABARITS: Record<
  "a5" | "depliant",
  { page: { largeur: number; hauteur: number }; zones: Zone[][] }
>;
export const CATALOGUE: { nom: string; zones: Zone[]; option: string }[];
export function attendus(choix: string): Attendu[];
export function controler(chemin: string, attendu: Attendu): string[];
export function apercus(
  chemin: string,
  attendu: Attendu,
  dossier: string,
): { nom: string; face: string }[];
export function empreinte(dossier: string, liste: Attendu[]): string;
