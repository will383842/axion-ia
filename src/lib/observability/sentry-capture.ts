// ⚠️ Atteint par le WORKER (tsx, hors Next) : aucun `server-only` ici.
//
// Aide commune pour les modules atteints à la fois par Next ET par le worker et qui rapportent
// à Sentry hors d'un `worker.on("failed")` (là, `captureWorkerError` reste l'outil).
//
// Sous tsx, `import * as Sentry from "@sentry/nextjs"` rend le build de la condition `import`
// (28 symboles) : `captureException` et `captureMessage` y sont ABSENTS, et l'appel lève un
// `TypeError` qui MASQUE l'erreur d'origine (observatoire-snapshot-worker, 2026-12). La
// résolution `require` du même paquet porte les deux fonctions (cf.
// `src/server/queue/lib/sentry-worker.ts`, mesure du 2026-09-01).
//
// Fail-soft : ces fonctions ne lèvent JAMAIS. Sans fonction résolue, elles ne font rien.

import { createRequire } from "node:module";

import * as Sentry from "@sentry/nextjs";

type Fonction = (...args: never[]) => unknown;

let moduleCjs: Record<string, unknown> | null | undefined;

function chargerCjs(): Record<string, unknown> | null {
  if (moduleCjs !== undefined) return moduleCjs;
  try {
    moduleCjs = createRequire(import.meta.url)("@sentry/nextjs") as Record<string, unknown>;
  } catch {
    moduleCjs = null;
  }
  return moduleCjs;
}

/** Résolue à chaque appel (jamais mise en cache sur le chemin nominal : les tests la remplacent). */
function resoudre(nom: "captureException" | "captureMessage"): Fonction | null {
  const direct = (Sentry as unknown as Record<string, unknown>)[nom];
  if (typeof direct === "function") return direct as Fonction;
  const repli = chargerCjs()?.[nom];
  return typeof repli === "function" ? (repli as Fonction) : null;
}

/** Équivalent sûr de `Sentry.captureException`. Ne lève jamais. */
export function capturerException(err: unknown, hint?: unknown): void {
  try {
    (resoudre("captureException") as ((e: unknown, h?: unknown) => unknown) | null)?.(err, hint);
  } catch {
    // Observabilité : jamais bloquante, jamais masquante.
  }
}

/** Équivalent sûr de `Sentry.captureMessage`. Ne lève jamais. */
export function capturerMessage(message: string, hint?: unknown): void {
  try {
    (resoudre("captureMessage") as ((m: string, h?: unknown) => unknown) | null)?.(message, hint);
  } catch {
    // Observabilité : jamais bloquante, jamais masquante.
  }
}
