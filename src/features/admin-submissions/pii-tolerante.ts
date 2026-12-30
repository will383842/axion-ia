/**
 * Lecture tolérante des coordonnées d'une demande : UNE valeur abîmée ne doit jamais rendre toute la liste, la fiche
 * ou l'export illisible. L'incident est signalé sans aucune donnée personnelle.
 */
import * as Sentry from "@sentry/nextjs";

import { decryptPii } from "@/lib/pii-crypto";

export const VALEUR_ILLISIBLE = "Illisible";

export function lirePii<T extends string | null | undefined>(valeur: T, etape: string): T {
  try {
    return decryptPii(valeur);
  } catch {
    console.error(`[admin-submissions] coordonnée illisible (${etape})`);
    try {
      Sentry.captureMessage("demandes : coordonnée illisible", {
        level: "error",
        tags: { service: "admin-submissions", etape },
      });
    } catch {
      // Sentry muet : rien d'autre à faire.
    }
    return VALEUR_ILLISIBLE as T;
  }
}
