/**
 * Trace écrite sur la ligne de commission d'origine quand elle est retenue à la suite d'un appel non retenu. C'est elle,
 * et non un état relu plus tard, qui dit d'où vient l'avoir (libellé neutre à la régénération, aucun e-mail de manquement).
 * Module à part : `manquement.ts` et `appel-non-retenu.ts` s'importent l'un l'autre.
 */
export const ACTION_RETENUE_APPEL_NON_RETENU = "commission_apporteur.retenue_appel_non_retenu";
