// Réseau d'apporteurs — les horodatages Redis de la surveillance des passages, SANS la file d'e-mails :
// un passage qui doit rester hors de Next (relevé Zoho) les écrit d'ici. Fail-soft : ne lève jamais.

import { redis } from "@/lib/redis";

import { signalerErreurReseau } from "./signaler";

export const PREFIXE_PASSAGE = "apporteurs:dernier-passage-reussi:";
export const TTL_PASSAGE_SEC = 30 * 86_400;

export function redisDeBuild(): boolean {
  return process.env.REDIS_URL?.includes("stub.invalid") === true;
}

/** Note le passage réussi. */
export async function noterPassageReussi(
  nom: string,
  maintenant: Date = new Date(),
): Promise<void> {
  if (redisDeBuild()) return;
  try {
    await redis.set(`${PREFIXE_PASSAGE}${nom}`, maintenant.toISOString(), "EX", TTL_PASSAGE_SEC);
  } catch (err) {
    signalerErreurReseau(`surveillance : horodatage ${nom}`, err);
  }
}

/**
 * Premier échec d'un passage qui n'a encore jamais réussi : démarre le délai (`NX` : ne le repousse
 * jamais). Sans cela, un relevé illisible depuis le début ne serait jamais signalé.
 */
export async function demarrerDelai(nom: string, maintenant: Date = new Date()): Promise<void> {
  if (redisDeBuild()) return;
  try {
    await redis.set(
      `${PREFIXE_PASSAGE}${nom}`,
      maintenant.toISOString(),
      "EX",
      TTL_PASSAGE_SEC,
      "NX",
    );
  } catch (err) {
    signalerErreurReseau(`surveillance : départ ${nom}`, err);
  }
}
