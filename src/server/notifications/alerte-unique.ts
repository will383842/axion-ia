/**
 * Alerte à envoyer UNE fois, sans la perdre : « envoyée » n'est retenu qu'après un envoi réussi
 * (mêmes deux clés que `dedup.ts`). Un échec libère la place : l'appelant garde son attente et rejoue.
 * Redis indisponible : l'envoi passe (doublon possible, jamais de perte).
 */
import { conclureEnvoi, libererEnvoi, reserverEnvoi } from "./dedup";

const TTL_90_JOURS = 90 * 86400;

export async function alerterUneFois(
  categorie: string,
  cle: string,
  envoyer: () => Promise<boolean>,
): Promise<boolean> {
  const place = await reserverEnvoi(categorie, cle);
  if (place.etat === "deja_envoye") return true;
  if (place.etat === "en_cours") return false;
  let parti = false;
  try {
    parti = await envoyer();
  } catch {
    parti = false;
  }
  await (parti ? conclureEnvoi(place, TTL_90_JOURS) : libererEnvoi(place));
  return parti;
}
