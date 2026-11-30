/**
 * Libellés (console) des documents annexes — module SANS import serveur : la fiche apporteur,
 * composant client, les affiche sans embarquer R2, Prisma ni `node:crypto`.
 *
 * Le module d'assemblage des annexes construit sa liste À PARTIR D'ICI : une seule source,
 * jamais deux. Ajouter une annexe sans son libellé ne compile pas ; la fiche dit donc toujours
 * les mêmes pièces que l'e-mail.
 */

export const LIBELLES_ANNEXES = {
  "fiche-commissions": "la fiche des commissions",
  livret: "le livret",
  "guide-demarrage": "le guide de démarrage",
  "fiche-loi-ia": "la fiche Loi IA",
} as const;

export type IdAnnexe = keyof typeof LIBELLES_ANNEXES;

/** Dans l'ordre d'envoi (celui de la liste assemblée des annexes). */
export const ORDRE_ANNEXES = [
  "fiche-commissions",
  "livret",
  "guide-demarrage",
  "fiche-loi-ia",
] as const satisfies readonly IdAnnexe[];

/** « la fiche des commissions, le livret, le guide de démarrage et la fiche Loi IA ». */
export const LISTE_LIBELLES_ANNEXES = ORDRE_ANNEXES.map((id) => LIBELLES_ANNEXES[id]);
