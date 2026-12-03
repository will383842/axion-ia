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
 * paire des oppositions du réseau (`secretsOppositionsReseau`, `GUIDES_RESEAU_HMAC_SECRET`, la clé
 * de `/api/content-gen/articles-epingles`) : aucune nouvelle clé à saisir.
 * ⛔ JAMAIS de repli sur `VIDEOS_STUDIO_HMAC_SECRET` (`secretsOppositionsReseau` y retombe : interdit
 * ici) : une fuite de la clé des vidéos ne doit pas ouvrir la route des épingles. Verrouillé par
 * `tests/unit/epingles/secret-sans-repli-video.spec.ts`.
 * ⚠️ Compromis : une fuite de la clé du réseau ouvre aussi la route des épingles. Définir la
 * variable propre dès qu'on veut pouvoir révoquer les deux usages séparément.
 * Le repli ne touche que la clé : le chemin signé, le journal anti-rejeu (`epingleReception`) et
 * le seau de débit (`internal:epingles`) restent propres à cette route.
 */
import { secretsOppositionsReseau } from "@/server/guides-reseau/config";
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

/** Secret propre valide, sinon paire des oppositions du réseau ; `null` si aucun n'est utilisable. */
export function secretsEpingles(env: Env = process.env): SecretsStudio | null {
  const courant = secretValide(env.EPINGLES_STUDIO_HMAC_SECRET);
  if (!courant) return secretsOppositionsReseau(env);
  return { courant, precedent: secretValide(env.EPINGLES_STUDIO_HMAC_SECRET_PRECEDENT) };
}
