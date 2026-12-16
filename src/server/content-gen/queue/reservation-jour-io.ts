import { redis } from "@/lib/redis";
import { prisma } from "@/lib/prisma";
import { lireDepensesGenerateurDepuisUsd } from "../../seo-pilotage/lecture-unique/depenses";
import { debutJourParis } from "../plan-365/plan-365";
import type { PortReservationJour } from "./reports-et-reservation";

/** Une réservation oubliée (crash) disparaît d'elle-même avec le hash du jour. */
const TTL_SECONDES = 2 * 24 * 3600;

/** Pose le champ du job (idempotent) et rend la somme des AUTRES champs, en une seule opération. */
const SCRIPT_RESERVER = `
redis.call('HSET', KEYS[1], ARGV[1], ARGV[2])
redis.call('EXPIRE', KEYS[1], ARGV[3])
local tout = redis.call('HGETALL', KEYS[1])
local somme = 0
for i = 1, #tout, 2 do
  if tout[i] ~= ARGV[1] then somme = somme + tonumber(tout[i + 1]) end
end
return tostring(somme)
`;

/** Redis lent ou hors ligne : on n'attend pas (la file d'attente de la connexion bloquerait le job). */
const DELAI_REDIS_MS = 1500;

function avecDelai<T>(p: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("redis : délai dépassé")), DELAI_REDIS_MS);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e: unknown) => {
        clearTimeout(t);
        reject(e instanceof Error ? e : new Error(String(e)));
      },
    );
  });
}

function cle(maintenant: Date): string {
  return `axion:cg:reservation-jour:${debutJourParis(maintenant).toISOString().slice(0, 10)}`;
}

export function portReservationJourReel(
  maintenant: () => Date = () => new Date(),
): PortReservationJour {
  return {
    reserver: async (jobId, montantUsd) => {
      const r = (await avecDelai(
        redis.eval(
          SCRIPT_RESERVER,
          1,
          cle(maintenant()),
          jobId,
          String(montantUsd),
          String(TTL_SECONDES),
        ) as Promise<unknown>,
      )) as unknown;
      const n = typeof r === "string" ? Number(r) : Number.NaN;
      return Number.isFinite(n) ? n : null;
    },
    liberer: async (jobId) => {
      await avecDelai(redis.hdel(cle(maintenant()), jobId));
    },
    depenseDuJour: () => lireDepensesGenerateurDepuisUsd(prisma, debutJourParis(maintenant())),
  };
}
