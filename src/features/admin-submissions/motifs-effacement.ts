/**
 * Constantes PURES de l'effacement d'un candidat (sans import) : importables depuis un composant
 * client sans tirer Prisma ni `node:crypto` (le garde, lui, est serveur).
 */

/**
 * Même mot que `MOT_CONFIRMATION` de `dossier-client/suppression-manuelle.ts` (un spec le vérifie) :
 * ce module-là tire le chiffrement et la base, trop lourd pour une constante.
 */
export const MOT_CONFIRMATION = "EFFACER";

export const MOTIFS_EFFACEMENT = ["test", "doublon", "demande_personne", "autre"] as const;
export type MotifEffacement = (typeof MOTIFS_EFFACEMENT)[number];

/** Longueur minimale du détail exigé pour le motif « Autre ». */
export const DETAIL_AUTRE_MIN = 3;

export const LIBELLE_MOTIF: Readonly<Record<MotifEffacement, string>> = {
  test: "Test",
  doublon: "Doublon",
  demande_personne: "Demande de la personne",
  autre: "Autre",
};
