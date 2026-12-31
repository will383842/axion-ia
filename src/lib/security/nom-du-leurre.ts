/**
 * Nom du champ piège dans le DOM. Volontairement sans signification : ni un gestionnaire de mots de
 * passe ni le remplissage automatique ne le reconnaissent. `website` était l'ancien nom : il reste lu,
 * pour les pages ouvertes avant la mise en ligne et les envois faits directement au serveur.
 */
export const NOM_DU_LEURRE = "ax_reserve";
export const ANCIEN_NOM_DU_LEURRE = "website";

/** Valeur du champ piège ; `null` s'il est absent ou vide. */
export function lireLeurre(formData: FormData): FormDataEntryValue | null {
  return formData.get(NOM_DU_LEURRE) || formData.get(ANCIEN_NOM_DU_LEURRE) || null;
}
