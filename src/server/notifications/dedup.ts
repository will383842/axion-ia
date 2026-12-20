// Hub notifications — déduplication Redis (Sprint Notif Infra 2026-05-26).
//
// Pattern : SET NX EX. Si la clé existe déjà → l'event est un doublon, on skip.
// Sinon on pose la clé avec TTL et on laisse passer.
// Fail-open si Redis indisponible (préserve la fonction notif > la dédup).

import { redis } from "@/lib/redis";

const PREFIX = "notif:dedup:";

/**
 * Retourne true si l'event est un doublon (déjà vu dans le TTL).
 * Fail-open : si Redis throw, retourne false (on laisse passer).
 */
export async function isDuplicate(
  category: string,
  dedupKey: string,
  ttlSec = 300,
): Promise<boolean> {
  if (process.env.REDIS_URL?.includes("stub.invalid")) return false;
  const key = `${PREFIX}${category}:${dedupKey}`;
  try {
    const result = await redis.set(key, "1", "EX", ttlSec, "NX");
    // SET NX retourne "OK" si la clé a été posée (= pas un doublon),
    // null si la clé existait déjà (= doublon).
    return result === null;
  } catch {
    return false;
  }
}

/**
 * Retire la clé de déduplication d'un envoi qui a ÉCHOUÉ (décision Will 15/10).
 *
 * `isDuplicate` pose la clé AVANT l'envoi — c'est ce qui empêche deux envois
 * simultanés du même fait. Mais une clé laissée en place après un échec
 * transformait le rejeu (même formulaire renvoyé, sondage Calendly suivant) en
 * « doublon » : l'alerte était perdue pour toute la durée du TTL. On la retire
 * donc dès que l'envoi n'a pas abouti. Fail-soft : Redis indisponible = rien.
 */
export async function libererDedup(category: string, dedupKey: string): Promise<void> {
  if (process.env.REDIS_URL?.includes("stub.invalid")) return;
  try {
    await redis.del(`${PREFIX}${category}:${dedupKey}`);
  } catch {
    // ignore : au pire, le rejeu attendra la fin du TTL
  }
}

// ─── Modèle à deux clés : « en cours » puis « envoyé » ──────────────────────────────────
//
// `isDuplicate` pose sa clé AVANT l'envoi : si le worker s'arrête entre la pose et l'envoi,
// la clé reste et l'alerte est perdue pour toute la durée du TTL. Pour une alerte urgente,
// ce modèle sépare les deux états :
//   1. « en cours » (court, 120 s par défaut, SET NX) : posée avant l'envoi, elle empêche deux
//      passages simultanés d'envoyer ; si le worker meurt, elle expire et l'alerte repart ;
//   2. « envoyé » (7 jours) : posée SEULEMENT après un envoi réussi.
// Chaque passage pose une valeur unique : libérer ou conclure ne supprime jamais la clé en
// cours d'un autre passage (cas d'un passage plus lent que le délai).
// Redis indisponible : l'envoi passe (doublon possible, jamais de perte).

const PREFIXE_EN_COURS = "notif:envoi:en-cours:";
const PREFIXE_ENVOYE = "notif:envoi:envoye:";

export const TTL_EN_COURS_SEC = 120;
export const TTL_ENVOYE_SEC = 7 * 86400;

/** Supprime la clé seulement si elle porte encore la valeur de CE passage. */
const SCRIPT_SUPPRIMER_SI_EGAL =
  'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end';

export type ReservationEnvoi =
  /** La place est à ce passage : envoyer, puis `conclureEnvoi` ou `libererEnvoi`. */
  | { etat: "reserve"; categorie: string; cle: string; jeton: string }
  /** Redis indisponible (ou adresse stub) : envoyer sans garde-fou. */
  | { etat: "sans_garde" }
  | { etat: "deja_envoye" }
  | { etat: "en_cours" };

function nouveauJeton(): string {
  return globalThis.crypto.randomUUID();
}

function estStub(): boolean {
  return Boolean(process.env.REDIS_URL?.includes("stub.invalid"));
}

async function supprimerSiEgal(key: string, jeton: string): Promise<void> {
  await redis.eval(SCRIPT_SUPPRIMER_SI_EGAL, 1, key, jeton);
}

/**
 * Réserve l'envoi. Fail-open : toute erreur Redis rend `sans_garde` (l'alerte part).
 */
export async function reserverEnvoi(
  categorie: string,
  cle: string,
  ttlEnCoursSec = TTL_EN_COURS_SEC,
): Promise<ReservationEnvoi> {
  if (estStub()) return { etat: "sans_garde" };
  const keyEnvoye = `${PREFIXE_ENVOYE}${categorie}:${cle}`;
  const keyEnCours = `${PREFIXE_EN_COURS}${categorie}:${cle}`;
  const jeton = nouveauJeton();
  try {
    if ((await redis.get(keyEnvoye)) !== null) return { etat: "deja_envoye" };
    const pose = await redis.set(keyEnCours, jeton, "EX", ttlEnCoursSec, "NX");
    if (pose === null) return { etat: "en_cours" };
    // Un passage a pu conclure entre la lecture et la pose : on relit avant d'envoyer.
    if ((await redis.get(keyEnvoye)) !== null) {
      await supprimerSiEgal(keyEnCours, jeton).catch(() => undefined);
      return { etat: "deja_envoye" };
    }
    return { etat: "reserve", categorie, cle, jeton };
  } catch {
    return { etat: "sans_garde" };
  }
}

/** Envoi réussi : pose « envoyé » (7 jours), puis retire la clé « en cours » de CE passage. */
export async function conclureEnvoi(
  r: ReservationEnvoi,
  ttlEnvoyeSec = TTL_ENVOYE_SEC,
): Promise<void> {
  if (r.etat !== "reserve") return;
  try {
    await redis.set(`${PREFIXE_ENVOYE}${r.categorie}:${r.cle}`, "1", "EX", ttlEnvoyeSec);
  } catch {
    // Redis tombé après l'envoi : « en cours » expirera, un doublon est possible, jamais une perte.
    return;
  }
  try {
    await supprimerSiEgal(`${PREFIXE_EN_COURS}${r.categorie}:${r.cle}`, r.jeton);
  } catch {
    // Expirera d'elle-même.
  }
}

/** Échec certain : libère la clé « en cours » de CE passage, jamais celle d'un autre. */
export async function libererEnvoi(r: ReservationEnvoi): Promise<void> {
  if (r.etat !== "reserve") return;
  try {
    await supprimerSiEgal(`${PREFIXE_EN_COURS}${r.categorie}:${r.cle}`, r.jeton);
  } catch {
    // Expirera d'elle-même (120 s).
  }
}
