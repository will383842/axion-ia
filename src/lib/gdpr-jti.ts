// Usage unique du jeton RGPD (export art. 15) — verdict L13.
//
// `verifyGdprToken` ne vérifie que signature et expiration : sans registre, le même lien rend
// l'export complet autant de fois qu'on veut pendant 24 h. On consomme donc le `jti` AVANT la
// collecte : `SET gdpr:export:jti:<jti> 1 EX 86400 NX`. Redis en panne ⇒ refus (jamais de
// repli permissif sur un export de données personnelles).

import { redis } from "@/lib/redis";

const TTL_SEC = 24 * 60 * 60;

export type ConsommationJti = "consomme" | "deja_utilise" | "indisponible";

export async function consommerJtiExport(jti: string): Promise<ConsommationJti> {
  try {
    const r = await redis.set(`gdpr:export:jti:${jti}`, "1", "EX", TTL_SEC, "NX");
    return r === "OK" ? "consomme" : "deja_utilise";
  } catch {
    return "indisponible";
  }
}
