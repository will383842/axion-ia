/**
 * Lecture tolérante du téléphone d'une demande pour les files de la console.
 * Un numéro illisible (clé changée, valeur abîmée) ne doit jamais rendre toute la file illisible : la carte reste
 * visible, sans numéro ni lien d'appel, et l'incident est signalé SANS donnée personnelle (aucun numéro, aucun nom).
 * Sans `server-only` : tourne aussi dans le worker.
 */
import * as Sentry from "@sentry/nextjs";

import { decryptPii } from "@/lib/pii-crypto";

export interface TelephoneLu {
  telephone: string | null;
  illisible: boolean;
}

export function lireTelephone(valeur: string | null | undefined, etape: string): TelephoneLu {
  if (!valeur) return { telephone: null, illisible: false };
  try {
    const clair = decryptPii(valeur);
    return clair ? { telephone: clair, illisible: false } : { telephone: null, illisible: false };
  } catch {
    console.error(`[file-console] téléphone illisible sur une carte (${etape})`);
    try {
      Sentry.captureMessage("file console : téléphone illisible", {
        level: "error",
        tags: { service: "file-console", etape },
      });
    } catch {
      // Sentry muet : rien d'autre à faire.
    }
    return { telephone: null, illisible: true };
  }
}
