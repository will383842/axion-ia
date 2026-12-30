/**
 * Rafraîchissement du jeton de session admin (callback `jwt` de `src/auth.ts`).
 *
 * Sprint 24 / B3 : à chaque rafraîchissement, le compte est relu en base sous
 * un cache de 60 s ; suspendu ou supprimé → `null`, Auth.js détruit la session.
 *
 * S1 (vérification finale du chantier visio, 30/09) : le RÔLE est relu avec le
 * statut et réécrit dans le jeton. Il n'était écrit qu'à la connexion : un
 * administrateur rétrogradé gardait, jusqu'à 30 jours, les droits de son
 * ancien rôle — dont la lecture des échanges clients (décision A2), que
 * `exigerAccesEchanges` et `gardeLectureEchanges` décident sur ce rôle.
 *
 * Version de session : un jeton dont la version diffère de celle du compte est
 * refusé (jeton sans version = 0). Voir `auth-reconduite.ts`.
 *
 * Durée maximale : `connecteLe` est écrit à la connexion ; au-delà de
 * `ADMIN_SESSION_MAX_HEURES`, le jeton est refusé. Un jeton sans date est
 * accepté et daté à sa première relecture.
 *
 * Module Node (Prisma) : jamais importé par la config Edge (`auth.config.ts`).
 */

import { prisma } from "./prisma";
import { reconduiteDemandee } from "./auth-reconduite";
import { heuresSessionMax } from "./duree-session-admin";

/** Rôles tenus à la double authentification quand `ADMIN_2FA_OBLIGATOIRE=true`. */
const ROLES_2FA_OBLIGATOIRE: ReadonlySet<string> = new Set(["super_admin", "admin"]);

/** Borne de révocation : un changement de statut ou de rôle vaut sous 60 s. */
export const CACHE_COMPTE_ADMIN_MS = 60_000;

interface CompteLu {
  readonly status: string;
  readonly role: string;
  readonly sessionVersion: number;
  readonly deuxFacteurs: boolean;
  readonly lu: number;
}

// Map de module : survit aux requêtes du runtime Node, bornée par les redémarrages.
const cache = new Map<string, CompteLu>();

/** Oublie un compte : à appeler après un changement qui doit valoir tout de suite. */
export function oublierCompteAdmin(id: string): void {
  const connu = cache.get(id);
  if (connu) cache.set(id, { ...connu, lu: Number.NEGATIVE_INFINITY });
}

/** Vide le cache (tests). */
export function oublierCacheAdmin(): void {
  cache.clear();
}

async function lireCompte(id: string, maintenant: number): Promise<CompteLu | null> {
  const enCache = cache.get(id);
  if (enCache && maintenant - enCache.lu < CACHE_COMPTE_ADMIN_MS) return enCache;
  const ligne = await prisma.adminUser.findUnique({
    where: { id },
    select: { status: true, role: true, sessionVersion: true, twoFactorEnabled: true },
  });
  if (!ligne) {
    cache.delete(id);
    return null;
  }
  const lu: CompteLu = {
    status: ligne.status,
    role: ligne.role,
    sessionVersion: ligne.sessionVersion ?? 0,
    deuxFacteurs: ligne.twoFactorEnabled === true,
    lu: maintenant,
  };
  cache.set(id, lu);
  return lu;
}

/**
 * Le callback `jwt` : copie l'identifiant à la connexion, puis relit statut
 * ET rôle. Rend `null` si le compte n'est plus actif ou si la version a changé.
 */
export async function rafraichirJetonAdmin<T extends Record<string, unknown>>(
  entree: {
    readonly token: T;
    readonly user?:
      | {
          readonly id?: string | undefined;
          readonly role?: unknown;
          readonly sessionVersion?: unknown;
        }
      | undefined;
  },
  maintenant: number = Date.now(),
): Promise<T | null> {
  const token: Record<string, unknown> = entree.token;
  if (entree.user) {
    token["id"] = entree.user.id;
    token["role"] = entree.user.role;
    token["versionSession"] = entree.user.sessionVersion ?? 0;
    token["connecteLe"] = maintenant;
  }
  const id = typeof token["id"] === "string" ? token["id"] : null;
  if (!id) return entree.token;
  if (typeof token["connecteLe"] !== "number") token["connecteLe"] = maintenant;
  const heures = heuresSessionMax();
  if (heures !== null && maintenant - (token["connecteLe"] as number) > heures * 3_600_000) {
    return null;
  }
  const version = typeof token["versionSession"] === "number" ? token["versionSession"] : 0;
  let compte = await lireCompte(id, maintenant);
  if (compte && compte.sessionVersion !== version) {
    // Le cache peut être en retard sur un jeton tout juste émis : relire.
    oublierCompteAdmin(id);
    compte = await lireCompte(id, maintenant);
  }
  if (!compte || compte.status !== "active") return null;
  if (
    compte.sessionVersion !== version &&
    !(compte.sessionVersion === version + 1 && (await reconduiteDemandee(id)))
  ) {
    return null;
  }
  token["versionSession"] = compte.sessionVersion;
  token["role"] = compte.role;
  token["activation2FARequise"] =
    process.env["ADMIN_2FA_OBLIGATOIRE"] === "true" &&
    ROLES_2FA_OBLIGATOIRE.has(compte.role) &&
    !compte.deuxFacteurs;
  return entree.token;
}
