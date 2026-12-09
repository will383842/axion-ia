/**
 * « Mon kit réseaux » : l'interface TYPÉE MINIMALE que consomme la page parcours. Les contenus (étapes
 * de chaque réseau) viennent d'une autre session, en données typées ; tant qu'ils ne sont pas là, la page
 * affiche « les étapes arrivent bientôt » et rien n'est inventé. Aucune donnée de personne ici.
 */
export type CleReseau = "facebook" | "instagram" | "linkedin" | "tiktok" | "google-business";

export const CLES_RESEAUX: readonly CleReseau[] = [
  "facebook",
  "instagram",
  "linkedin",
  "tiktok",
  "google-business",
];

export interface EtapeKit {
  titre: string;
  texte: string;
}

export interface ReseauKit {
  cle: CleReseau;
  nom: string;
  /** Le parcours pas à pas, dans l'ordre. Vide : « les étapes arrivent bientôt ». */
  etapes: readonly EtapeKit[];
}

/** Les trois images du kit, par pièce. */
export type PieceKit = "banniere-bureau" | "banniere-mobile" | "photo-profil";

export const PIECES_KIT: readonly PieceKit[] = [
  "banniere-bureau",
  "banniere-mobile",
  "photo-profil",
];

export function pieceKit(valeur: string): PieceKit | null {
  return (PIECES_KIT as readonly string[]).includes(valeur) ? (valeur as PieceKit) : null;
}
