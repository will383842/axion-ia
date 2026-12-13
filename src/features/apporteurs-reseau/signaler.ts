// ⚠️ Atteint par le WORKER (tsx, hors Next) : aucun `server-only` ici.
// Sous le worker, `import * as Sentry from "@sentry/nextjs"` n'expose PAS `captureException`
// (cf. `src/server/queue/lib/sentry-worker.ts`) : on passe donc par `captureWorkerError`,
// qui sait résoudre la fonction par l'autre chemin et ne lève jamais.

import { erreurNeutre } from "./nom-erreur-neutre";
import { captureWorkerError } from "@/server/queue/lib/sentry-worker";

/**
 * Signale une erreur du réseau d'apporteurs à Sentry. Fail-soft : ne lève JAMAIS, que l'on
 * soit sous Next ou sous le worker. Ne jamais passer de donnée personnelle dans `contexte`.
 */
export function signalerErreurReseau(contexte: string, err: unknown): void {
  try {
    // NOM de l'erreur seulement : ni message, ni pile, ni jeton (voir nom-erreur-neutre.ts).
    // Seul survit un numéro de pièce (AXI-APP-AAAA-NNNN) : motif strict, aucune donnée personnelle.
    const pieces =
      err instanceof Error ? [...new Set(err.message.match(/AXI-APP-\d{4}-\d{4}/g) ?? [])] : [];
    const complet = pieces.length > 0 ? `${contexte} ${pieces.join(" ")}` : contexte;
    captureWorkerError("apporteur-crons", "apporteur-crons", undefined, erreurNeutre(err, complet));
  } catch {
    // Observabilité : jamais bloquante.
  }
}
