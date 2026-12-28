/**
 * Compteurs Redis du journal et des alertes de connexion.
 *
 * Chaque appel attend au plus le délai de `rate-limit.ts`, puis lève : l'appelant décide de la
 * suite. Chaque clé est posée avec son expiration dans la même transaction, et aucune ne passe
 * sous zéro.
 */
import type { ChainableCommander } from "ioredis";

import { attenteBornee } from "@/lib/rate-limit";
import { redis } from "@/lib/redis";

async function transaction(
  remplir: (t: ChainableCommander) => ChainableCommander,
): Promise<unknown[]> {
  const r = await attenteBornee(remplir(redis.multi()).exec());
  if (!r || r.some(([erreur]) => erreur)) throw new Error("compteur : transaction en erreur");
  return r.map(([, valeur]) => valeur);
}

/** Ajoute `n` et rend le total. L'expiration court depuis le premier ajout. */
export async function ajouter(cle: string, dureeS: number, n = 1): Promise<number> {
  const r = await transaction((t) => t.set(cle, 0, "EX", dureeS, "NX").incrby(cle, n));
  return Number(r[1]);
}

/** Lit le total et le remet à zéro, sans perdre un ajout simultané. */
export async function prendre(cle: string): Promise<number> {
  const r = await transaction((t) => t.get(cle).del(cle));
  return Number(r[0] ?? 0);
}

export async function lire(cle: string): Promise<number> {
  return Number((await attenteBornee(redis.get(cle))) ?? 0);
}

/** Vrai si la clé n'existait pas : elle est alors posée pour `dureeS` secondes. */
export async function poserUneFois(cle: string, dureeS: number): Promise<boolean> {
  return (await attenteBornee(redis.set(cle, "1", "EX", dureeS, "NX"))) === "OK";
}

/** Ajuste l'expiration, sans attendre : la commande peut suivre une panne. */
export function raccourcir(cle: string, dureeS: number): void {
  void redis.expire(cle, dureeS).catch(() => {});
}

/** Fenêtre glissante : ajoute un échec, vrai si `seuil` est atteint. Garde au plus `seuil` entrées. */
export async function seuilAtteint(cle: string, seuil: number, dureeMs: number): Promise<boolean> {
  const maintenant = Date.now();
  const membre = `${maintenant}:${Math.random().toString(36).slice(2, 10)}`;
  const r = await transaction((t) =>
    t
      .zremrangebyscore(cle, 0, maintenant - dureeMs)
      .zadd(cle, maintenant, membre)
      .zremrangebyrank(cle, 0, -(seuil + 1))
      .zcard(cle)
      .pexpire(cle, dureeMs),
  );
  return Number(r[3]) >= seuil;
}
