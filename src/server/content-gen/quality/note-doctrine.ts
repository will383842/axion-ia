import { pointsNonForcables } from "@/server/content-gen/quality/refus-non-forcables";
import type { DoctrineCheckResult } from "@/server/content-gen/quality/doctrine-check";

/**
 * La doctrine est-elle respectée, pour la NOTE de qualité ?
 *
 * `checkDoctrine` signale tout montant en euros hors grille, y compris celui d'un exemple
 * (« un plat vendu 9,80 € »). Compté tel quel, il retire 30 points et sort l'article de Google.
 * Ici, un montant ne pénalise que s'il est présenté comme un prix de la maison ; toute autre
 * violation bloquante (financement, SIREN, phrase interdite…) pénalise toujours.
 */
export function doctrinePasseePourLaNote(
  contentType: string,
  sortie: unknown,
  doctrine: Pick<DoctrineCheckResult, "passed" | "blockingViolations">,
): boolean {
  if (doctrine.passed) return true;
  const violations = doctrine.blockingViolations;
  if (violations.length === 0) return false;
  if (violations.some((v) => !v.pattern.startsWith("prix-non-SSOT:"))) return false;
  return pointsNonForcables(contentType, sortie).length === 0;
}
