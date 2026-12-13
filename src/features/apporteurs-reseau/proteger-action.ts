// Filet des actions de la console des apporteurs : une panne imprévue (base, réseau…) rend un
// message exact au lieu de faire tomber la fiche. Sentry reçoit le NOM de l'erreur seul.
import * as Sentry from "@sentry/nextjs";

import { erreurNeutre } from "./nom-erreur-neutre";

export async function protegerAction<T extends { ok: boolean }>(
  etape: string,
  action: () => Promise<T>,
  messageEchec: string,
): Promise<T | { ok: false; message: string }> {
  try {
    return await action();
  } catch (err) {
    // Une redirection ou un « not found » de Next ne sont pas des pannes : on les laisse passer.
    const digest = (err as { digest?: unknown } | null)?.digest;
    if (typeof digest === "string" && /^NEXT_(REDIRECT|NOT_FOUND|HTTP_ERROR_FALLBACK)/.test(digest))
      throw err;
    try {
      Sentry.captureException(erreurNeutre(err, "apporteurs"), {
        tags: { action: "apporteurs-console", step: etape },
      });
    } catch {
      // jamais bloquant
    }
    return { ok: false, message: messageEchec };
  }
}
