// Anti-rejeu des codes TOTP : un code accepté ne sert qu'une fois, pour la
// connexion comme pour « Changer de téléphone » et « Régénérer mes codes ».
// Partagé par `src/auth.ts` et `src/features/admin-auth/actions.ts`.

import { createHash } from "node:crypto";

import { redis } from "./redis";

/** Durée de mémoire d'un code TOTP déjà accepté (SET NX EX). */
export const DUREE_ANTI_REJEU_TOTP_S = 120;

/**
 * Réserve un code TOTP pour ce compte : vrai la première fois, faux si le même
 * code a déjà servi. La clé ne contient qu'une empreinte du code. Redis muet :
 * refus.
 */
export async function reserverCodeTotp(adminUserId: string, code: string): Promise<boolean> {
  try {
    const empreinte = createHash("sha256").update(code).digest("hex");
    const r = await redis.set(
      `auth:totp-utilise:${adminUserId}:${empreinte}`,
      "1",
      "EX",
      DUREE_ANTI_REJEU_TOTP_S,
      "NX",
    );
    return r === "OK";
  } catch {
    return false;
  }
}
