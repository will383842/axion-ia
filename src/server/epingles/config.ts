/**
 * ÉPINGLES SUR LES PAGES — l'INTERRUPTEUR et les SECRETS (lot S-2, plan § 2.2).
 *
 * 🔴 ÉTEINT PAR DÉFAUT. Tant que `EPINGLES_SUR_PAGES_ENABLED` n'est pas exactement `"true"`, la
 * réception répond 503 et rien n'est lu ni écrit.
 *
 * Même convention que `src/server/videos/config.ts` : lecture en `process.env` brut, HORS schéma
 * `env.ts` (la validation Zod du build GH Actions n'est pas touchée), défaut sûr `false`.
 *
 * ⛔ Lu AU RUNTIME uniquement (Coolify, scope RUN, conteneur app). Jamais un build-arg : un
 * drapeau lu par une route statique serait figé au build (incident P3-01).
 *
 * Un secret par usage (plan § 2.2) : `EPINGLES_STUDIO_HMAC_SECRET`, jamais celui des vidéos.
 */
import type { SecretsStudio } from "@/server/videos/config";

type Env = Readonly<Record<string, string | undefined>>;

export const LONGUEUR_MIN_SECRET_EPINGLES = 32;

/** `true` uniquement si `EPINGLES_SUR_PAGES_ENABLED === "true"`. */
export function epinglesSurPagesActives(env: Env = process.env): boolean {
  return env.EPINGLES_SUR_PAGES_ENABLED === "true";
}

/**
 * Lot S-7 : interrupteur du RETRAIT réel des orphelins. ÉTEINT par défaut ; l'ESSAI reste toujours
 * possible. `true` uniquement si `EPINGLES_ORPHELINS_RETRAIT_ENABLED === "true"` (runtime, app).
 */
export function retraitOrphelinsActif(env: Env = process.env): boolean {
  return env.EPINGLES_ORPHELINS_RETRAIT_ENABLED === "true";
}

function secretValide(v: string | undefined): string | null {
  const s = v?.trim();
  return s && s.length >= LONGUEUR_MIN_SECRET_EPINGLES ? s : null;
}

/** Secret courant (+ précédent, pendant une rotation) ; `null` si le courant manque ou est court. */
export function secretsEpingles(env: Env = process.env): SecretsStudio | null {
  const courant = secretValide(env.EPINGLES_STUDIO_HMAC_SECRET);
  if (!courant) return null;
  return { courant, precedent: secretValide(env.EPINGLES_STUDIO_HMAC_SECRET_PRECEDENT) };
}
