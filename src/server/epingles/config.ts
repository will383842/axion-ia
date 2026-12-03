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
 * Secret : `EPINGLES_STUDIO_HMAC_SECRET` (+ `_PRECEDENT`) s'il est valide ; SINON repli sur la
 * paire déjà en production des guides du réseau (`secretsGuidesReseau`, la clé que le Studio
 * utilise déjà pour `/api/content-gen/articles-epingles`) : aucune nouvelle clé à saisir.
 * ⚠️ Compromis : une fuite de cette clé ouvre aussi la route des épingles. Définir la variable
 * propre dès qu'on veut pouvoir révoquer les deux usages séparément.
 * Le repli ne touche que la clé : le chemin signé, le journal anti-rejeu (`epingleReception`) et
 * le seau de débit (`internal:epingles`) restent propres à cette route.
 */
import { secretsGuidesReseau } from "@/server/guides-reseau/config";
import type { SecretsStudio } from "@/server/videos/config";

type Env = Readonly<Record<string, string | undefined>>;

export const LONGUEUR_MIN_SECRET_EPINGLES = 32;

/** `true` uniquement si `EPINGLES_SUR_PAGES_ENABLED === "true"`. */
export function epinglesSurPagesActives(env: Env = process.env): boolean {
  return env.EPINGLES_SUR_PAGES_ENABLED === "true";
}

function secretValide(v: string | undefined): string | null {
  const s = v?.trim();
  return s && s.length >= LONGUEUR_MIN_SECRET_EPINGLES ? s : null;
}

/** Secret propre valide, sinon paire des guides du réseau ; `null` si aucun n'est utilisable. */
export function secretsEpingles(env: Env = process.env): SecretsStudio | null {
  const courant = secretValide(env.EPINGLES_STUDIO_HMAC_SECRET);
  if (!courant) return secretsGuidesReseau(env);
  return { courant, precedent: secretValide(env.EPINGLES_STUDIO_HMAC_SECRET_PRECEDENT) };
}
