/**
 * Rotation des clés Anthropic pour les appels HORS générateur de contenu
 * (recherche/fact-check, banque d'images, supports Qualiopi…).
 *
 * Aucune 2e logique : tout passe par `anthropic-keys.ts` (ordre 1,2,3 ou
 * ANTHROPIC_KEY_ORDER_CONTENT_GEN, état Redis partagé app/worker, masquage des clés).
 *
 * - Clés lues dans l'objet `env` passé (par défaut process.env) : ANTHROPIC_API_KEY,
 *   ANTHROPIC_API_KEY_2, ANTHROPIC_API_KEY_3.
 * - Une clé contenant « stub.invalid » (build) est considérée absente : aucun appel réseau.
 * - Une seule clé utilisable : appel direct (comportement d'avant).
 * - L'erreur relancée garde le statut HTTP d'origine ; en cours de flux, aucune rotation
 *   (règles de `appelerAvecRotationCles`).
 * - Redis et l'alerte sont chargés à la demande (pas d'effet de bord à l'import).
 */
import { ProviderError } from "./IProvider";
import {
  appelerAvecRotationCles,
  creerEtatCles,
  listerCles,
  type EnvCles,
  type EtatCles,
} from "./anthropic-keys";

const USAGE = "content_gen" as const;
const MARQUE_STUB = "stub.invalid";
const NOMS_CLES = ["ANTHROPIC_API_KEY", "ANTHROPIC_API_KEY_2", "ANTHROPIC_API_KEY_3"] as const;

/** Copie de l'environnement où les clés de build (stub) sont retirées. */
function sansStub(env: EnvCles): EnvCles {
  const copie: EnvCles = { ...env };
  for (const nom of NOMS_CLES) {
    if (copie[nom]?.includes(MARQUE_STUB)) copie[nom] = undefined;
  }
  return copie;
}

/** « absente » : aucune des 3 variables ; « stub » : seulement des clés de build ; « ok ». */
export function diagnosticClesAnthropic(
  env: EnvCles = process.env as EnvCles,
): "absente" | "stub" | "ok" {
  const remplies = NOMS_CLES.filter((nom) => env[nom]?.trim());
  if (remplies.length === 0) return "absente";
  return listerCles(sansStub(env), USAGE).length === 0 ? "stub" : "ok";
}

let etatPartage: EtatCles | undefined;

async function etatCles(): Promise<EtatCles> {
  if (!etatPartage) {
    const { redis } = await import("@/lib/redis");
    etatPartage = creerEtatCles({ redis });
  }
  return etatPartage;
}

/**
 * Appelle `appel(cle)` avec la rotation 1→2→3 (crédit épuisé 400/402 ou clé refusée 401/403).
 * 429, 5xx et délais : aucune rotation, l'erreur est relancée telle quelle.
 */
export async function appelerAnthropicAvecCles<T>(
  appel: (cle: string) => Promise<T>,
  env: EnvCles = process.env as EnvCles,
  etatInjecte?: EtatCles,
): Promise<T> {
  const propre = sansStub(env);
  const cles = listerCles(propre, USAGE);
  if (cles.length === 0) {
    throw new ProviderError("Anthropic : aucune clé configurée", "auth_failed", "anthropic", false);
  }
  if (cles.length === 1) return appel(cles[0]!.cle);
  const etat = etatInjecte ?? (await etatCles());
  return appelerAvecRotationCles(appel, {
    env: propre,
    usage: USAGE,
    etat,
    surMarque: async ({ index, motif }) => {
      const { alerterCleAnthropic } = await import("./anthropic-credit-alert");
      return alerterCleAnthropic(index, motif);
    },
  });
}
