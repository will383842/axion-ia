// Compteur quotidien de l'API Indexing de Google (quota : 200 notifications par jour).
// Le jour est celui du fuseau Pacifique, comme la remise à zéro du quota côté Google.
// Clé Redis : google-indexing:quota:<AAAA-MM-JJ>. Lecture seule pour la console ; le seul
// écrivain est le worker de la file `content-google-indexing`. Jamais bloquant.

import { redis } from "@/lib/redis";

export const QUOTA_GOOGLE_PAR_JOUR = 200;
const TTL_SECONDES = 3 * 24 * 60 * 60;

/** Jour calendaire en heure du Pacifique (AAAA-MM-JJ). */
export function jourPacifique(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function cleQuotaGoogle(now: Date = new Date()): string {
  return `google-indexing:quota:${jourPacifique(now)}`;
}

/** Ajoute 1 au compteur du jour. Renvoie null si Redis est illisible (jamais d'exception). */
export async function incrementerQuotaGoogle(now: Date = new Date()): Promise<number | null> {
  try {
    const cle = cleQuotaGoogle(now);
    const n = await redis.incr(cle);
    if (n === 1) await redis.expire(cle, TTL_SECONDES);
    return typeof n === "number" ? n : null;
  } catch {
    return null;
  }
}

/** Notifications envoyées aujourd'hui ; null = illisible (jamais 0 par défaut). */
export async function lireQuotaGoogle(now: Date = new Date()): Promise<number | null> {
  try {
    const v = await redis.get(cleQuotaGoogle(now));
    if (v === null || v === undefined) return 0;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

/** Retraits d'offres déjà mis en file (clé gardée 3 jours, au-delà de la fenêtre de 48 h). */
export const registreRetraitsGoogle = {
  async deja(cle: string): Promise<boolean> {
    try {
      return (await redis.get(`google-indexing:retrait:${cle}`)) != null;
    } catch {
      return false; // doute : on renvoie (un retrait en double ne coûte qu'une unité de quota)
    }
  },
  async poser(cle: string): Promise<void> {
    try {
      await redis.set(`google-indexing:retrait:${cle}`, "1", "EX", TTL_SECONDES);
    } catch {
      // Redis illisible : le retrait repartira au passage suivant.
    }
  },
};
