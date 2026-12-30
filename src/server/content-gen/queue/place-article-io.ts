/**
 * Places d'articles du jour : un ensemble Redis par jour de PARIS (un membre par article), pris de
 * façon atomique. Un article qui a déjà sa place la garde : jamais compté deux fois.
 */
import { redis } from "@/lib/redis";
import { jourParis } from "../plan-365/jour";

/** Une place prise ce jour-là, ou `pleine`. `jour` sert à rendre la place, même après minuit. */
export type PrisePlace =
  { readonly etat: "nouvelle" | "deja"; readonly jour: string } | { readonly etat: "pleine" };

export interface PortPlacesArticles {
  readonly prendre: (jobId: string, plafond: number) => Promise<PrisePlace>;
  readonly rendre: (jobId: string, jour: string) => Promise<void>;
}

const TTL_SECONDES = 2 * 24 * 3600;

const SCRIPT_PRENDRE = `
if redis.call('SISMEMBER', KEYS[1], ARGV[1]) == 1 then return 'deja' end
if redis.call('SCARD', KEYS[1]) >= tonumber(ARGV[2]) then return 'pleine' end
redis.call('SADD', KEYS[1], ARGV[1])
redis.call('EXPIRE', KEYS[1], ARGV[3])
return 'nouvelle'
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

export function clePlacesArticles(jour: string): string {
  return `axion:cg:articles-jour:${jour}`;
}

export function portPlacesArticlesReel(
  maintenant: () => Date = () => new Date(),
): PortPlacesArticles {
  return {
    prendre: async (jobId, plafond) => {
      const jour = jourParis(maintenant());
      const r = (await avecDelai(
        redis.eval(
          SCRIPT_PRENDRE,
          1,
          clePlacesArticles(jour),
          jobId,
          String(plafond),
          String(TTL_SECONDES),
        ) as Promise<unknown>,
      )) as unknown;
      if (r === "pleine") return { etat: "pleine" };
      if (r === "nouvelle" || r === "deja") return { etat: r, jour };
      throw new Error("redis : réponse illisible");
    },
    rendre: async (jobId, jour) => {
      await avecDelai(redis.srem(clePlacesArticles(jour), jobId));
    },
  };
}
