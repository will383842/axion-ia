/**
 * Fichiers sortis du dossier du nouvel espace (`_v10`) vers `_communs` (lots 0-C1 et 0-C2). Ils restent
 * soumis aux mêmes gardes que `_v10`. UNE seule liste : tout fichier sorti plus tard s'ajoute ici.
 */
export const DOSSIER_COMMUNS = "src/app/apporteur/dossier/[id]/[jeton]/_communs";

export const SORTIS_DE_V10: readonly string[] = [
  "Feuille.tsx",
  "LienDiscret.tsx",
  "LienEnvoye.tsx",
  "PasDeMessage.tsx",
  "textes-acces.ts",
  "textes-communs.ts",
].map((f) => `${DOSSIER_COMMUNS}/${f}`);

/** Ceux des fichiers sortis qui ne portent que des textes. */
export const FICHIER_DE_TEXTES_SORTI = /\/_communs\/textes-[\w-]+\.ts$/;
