/**
 * Réseau d'apporteurs — la suite d'accueil après la contresignature (lot 11-C2).
 *
 * ABSENT = ÉTEINT : allumé SEULEMENT si `APPORTEUR_SUITE_ACCUEIL_ENABLED` vaut exactement "true".
 * Lu à CHAQUE appel. À poser sur le worker (le passage qui envoie) ET sur le site (la « Bienvenue »
 * qui ne répète plus un lien de dossier déjà parti). Éteint : aucun e-mail, aucune ligne écrite.
 */
export function suiteAccueilActive(): boolean {
  return process.env.APPORTEUR_SUITE_ACCUEIL_ENABLED === "true";
}
