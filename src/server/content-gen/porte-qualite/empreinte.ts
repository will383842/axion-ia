/**
 * Empreinte du texte jugé par la porte qualité (titre + corps). Écrite avec chaque verdict
 * (enveloppe `criteres.empreinte`) et recalculée sur la sortie relue au moment d'un forçage :
 * égales = le verdict juge bien le texte actuel. Ne dépend d'aucune date (`updatedAt` bouge à
 * chaque écriture du worker d'amélioration, même sans changement de texte).
 */

import { createHash } from "node:crypto";

const texte = (v: unknown): string => (typeof v === "string" && v.trim() ? v : "");

export function empreinteTexte(titre: string, corpsHtml: string): string {
  return createHash("sha256").update(`${titre}\u0000${corpsHtml}`).digest("hex");
}

/** `null` si la sortie n'a pas de corps exploitable. */
export function empreinteSortie(sortie: unknown): string | null {
  if (typeof sortie !== "object" || sortie === null || Array.isArray(sortie)) return null;
  const s = sortie as Record<string, unknown>;
  const corps = texte(s.bodyHtml);
  if (!corps) return null;
  return empreinteTexte(texte(s.title), corps);
}

/** Empreinte écrite dans l'enveloppe `ContentQualityVerdict.criteres` ; `null` si absente (ancien verdict). */
export function empreinteDuVerdict(criteres: unknown): string | null {
  if (typeof criteres !== "object" || criteres === null || Array.isArray(criteres)) return null;
  const e = (criteres as Record<string, unknown>).empreinte;
  return typeof e === "string" && e.length > 0 ? e : null;
}
