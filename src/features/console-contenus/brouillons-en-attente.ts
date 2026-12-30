// Nombre de brouillons en attente, pour l'avertissement de la page Campagnes. Une panne de cette lecture
// ne doit pas cacher les campagnes : le nombre est alors inconnu (`null`), jamais zéro.

import { compterARelire } from "./compteurs";

export async function compterBrouillonsOuNull(): Promise<number | null> {
  try {
    return await compterARelire();
  } catch (erreur) {
    console.error("[console-contenus] brouillons en attente illisibles", erreur);
    return null;
  }
}
