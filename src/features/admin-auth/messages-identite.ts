// Messages de refus de la vérification d'identité, partagés par le serveur, les
// formulaires (pour désigner le champ fautif) et les tests. Aucun import : ce
// module est lu aussi côté navigateur.

/** Activation et gestion de sa propre double authentification. */
export const MSG_MOT_DE_PASSE_INCORRECT = "Mot de passe incorrect.";
/** Vérification avant une action sensible (`refusIdentiteAppelant`). */
export const MSG_MOT_DE_PASSE_ACTUEL_INCORRECT = "Mot de passe actuel incorrect.";
export const MSG_CODE_REFUSE = "Code incorrect ou déjà utilisé.";
