// Titres tapés puis refusés : gardés 10 minutes pour revenir dans la zone (ils ne tiennent pas dans
// l'adresse). Une entrée par personne et par formulaire.
import { redis } from "@/lib/redis";

const DUREE_S = 600;
const LONGUEUR_MAX = 20000;

const cle = (auteur: string, cible: string): string => `f156:saisie:${auteur}:${cible}`;

/** `false` : saisie non gardée (Redis en panne), l'écran doit le dire. */
export async function garderSaisie(auteur: string, cible: string, texte: string): Promise<boolean> {
  try {
    await redis.set(cle(auteur, cible), texte.slice(0, LONGUEUR_MAX), "EX", DUREE_S);
    return true;
  } catch {
    return false;
  }
}

export async function lireSaisie(auteur: string, cible: string): Promise<string | undefined> {
  try {
    return (await redis.get(cle(auteur, cible))) ?? undefined;
  } catch {
    return undefined;
  }
}
