/**
 * Les flyers 2027 qui impriment un PRIX (La Journée IA, Toutes nos offres) : ni listés ni servis tant que
 * `APPORTEUR_FLYERS_PRIX_ENABLED` ne vaut pas exactement "true". ABSENT = ÉTEINT, lu à chaque appel, côté
 * serveur seulement. Le code ne le pose jamais.
 */
export function flyersPrixActifs(): boolean {
  return process.env.APPORTEUR_FLYERS_PRIX_ENABLED === "true";
}
