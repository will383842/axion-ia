/**
 * Réseau d'apporteurs — l'interrupteur des guides « Pour moi » du nouvel espace : page Facebook, médias, textes
 * pour les médias, dossier média à son nom, publications d'Axion-IA.com, « Comment me développer ».
 * Ouvre : le bloc dans « Mes supports », les écrans `?guide=<clé>` et la route `supports/dossier-media/pdf`.
 *
 * ABSENT = ÉTEINT : allumé SEULEMENT si `APPORTEUR_GUIDES_ENABLED` vaut exactement "true". Lu à chaque appel,
 * côté serveur seulement. Le code ne le pose jamais.
 */
export function guidesActifs(): boolean {
  return process.env.APPORTEUR_GUIDES_ENABLED === "true";
}
