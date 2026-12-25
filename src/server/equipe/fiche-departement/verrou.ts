// Fiche locale par département (LOCAL-2, 2.1) : verrou par département, posé dans Redis.
//
// Un verrou à durée limitée (jamais une transaction ouverte pendant l'appel au modèle, qui dure plusieurs minutes).
// Fermé en cas de doute : Redis en panne ou factice (build) = verrou refusé, donc aucune recherche payante.
// Libération par compare-et-supprime : on ne retire que son propre jeton.

import { randomUUID } from "node:crypto";

import { redis } from "@/lib/redis";

/** Plus long que le délai total de l'appel (240 s) + contrôle + écriture. */
export const DUREE_VERROU_FICHE_SEC = 600;

const PREFIXE = "verrou:fiche-departement:";

const SCRIPT_RELACHER =
  'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end';

export interface ClientVerrou {
  set: (...args: unknown[]) => Promise<unknown>;
  eval: (...args: unknown[]) => Promise<unknown>;
}

export interface VerrouFiche {
  readonly jeton: string;
  liberer: () => Promise<void>;
}

function redisFactice(): boolean {
  return process.env.REDIS_URL?.includes("stub.invalid") ?? false;
}

/** Prend le verrou du département ; `null` s'il est tenu par une autre tâche, ou si Redis ne répond pas. */
export async function prendreVerrouFiche(
  code: string,
  client: ClientVerrou = redis as unknown as ClientVerrou,
  jeton: string = randomUUID(),
): Promise<VerrouFiche | null> {
  if (client === (redis as unknown as ClientVerrou) && redisFactice()) return null;
  const cle = `${PREFIXE}${code.toLowerCase()}`;
  try {
    const r = await client.set(cle, jeton, "EX", DUREE_VERROU_FICHE_SEC, "NX");
    if (r !== "OK") return null;
  } catch {
    return null;
  }
  return {
    jeton,
    liberer: async () => {
      try {
        await client.eval(SCRIPT_RELACHER, 1, cle, jeton);
      } catch {
        // Le verrou expire de lui-même.
      }
    },
  };
}
