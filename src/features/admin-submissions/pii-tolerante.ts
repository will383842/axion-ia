/**
 * Lecture tolérante des coordonnées d'une demande : UNE valeur abîmée ne doit jamais rendre toute la liste, la fiche
 * ou l'export illisible. L'incident est signalé sans aucune donnée personnelle.
 */
import * as Sentry from "@sentry/nextjs";

import { decryptPii, PII_DECRYPT_PLACEHOLDER } from "@/lib/pii-crypto";

export const VALEUR_ILLISIBLE = "Illisible";

/** Clé de chiffrement perdue = toutes les lignes illisibles : un signalement par étape et par minute suffit. */
const SIGNALEMENT_MS = 60_000;
const derniers = new Map<string, number>();

function signaler(etape: string): void {
  const maintenant = Date.now();
  if (maintenant - (derniers.get(etape) ?? Number.NEGATIVE_INFINITY) < SIGNALEMENT_MS) return;
  derniers.set(etape, maintenant);
  console.error(`[admin-submissions] coordonnée illisible (${etape})`);
  try {
    Sentry.captureMessage("demandes : coordonnée illisible", {
      level: "error",
      tags: { service: "admin-submissions", etape },
    });
  } catch {
    // Sentry muet : rien d'autre à faire.
  }
}

export function lirePii<T extends string | null | undefined>(valeur: T, etape: string): T {
  try {
    const lue = decryptPii(valeur);
    // Clé absente : `decryptPii` ne lève pas, il rend une mention technique.
    if (lue !== PII_DECRYPT_PLACEHOLDER) return lue;
  } catch {
    // Valeur abîmée ou mauvaise clé : même suite.
  }
  signaler(etape);
  return VALEUR_ILLISIBLE as T;
}
