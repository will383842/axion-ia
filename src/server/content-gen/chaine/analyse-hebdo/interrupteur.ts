/**
 * Interrupteur de l'analyse hebdomadaire : celui de la CHAÎNE (`CONTENT_CHAINE_EDITORIALE`,
 * conception § 10 et § 12). ÉTEINT par défaut ; seul « true » exact l'allume.
 *
 * Le worker vit hors du dossier `chaine/` : il importe CE fichier, jamais `roles/`, pour que la
 * garde « aucun code hors chaîne n'importe les rôles » reste vraie.
 */
export { chaineAllumee as analyseHebdoActive } from "../roles/interrupteur";
