/**
 * Empreinte du texte jugé par la porte qualité (titre + corps + méta-description + réponse directe + point clé + metaTitle + FAQ). Écrite avec chaque verdict
 * (enveloppe `criteres.empreinte`) et recalculée sur la sortie relue au moment d'un forçage :
 * égales = le verdict juge bien le texte actuel. Ne dépend d'aucune date (`updatedAt` bouge à
 * chaque écriture du worker d'amélioration, même sans changement de texte).
 */

import { createHash } from "node:crypto";

const texte = (v: unknown): string => (typeof v === "string" && v.trim() ? v : "");

export interface ChampsEmpreinte {
  readonly metaDescription?: string | null | undefined;
  readonly directAnswer?: string | null | undefined;
  readonly keyTakeaway?: string | null | undefined;
  readonly metaTitle?: string | null | undefined;
  /** FAQ mise à plat par `texteFaq` : même chaîne des deux côtés (écran / serveur / porte). */
  readonly faq?: string | null | undefined;
}

/** FAQ mise à plat (« question réponse » par ligne). `""` si vide. Format unique de l'empreinte. */
export function texteFaq(faq: unknown): string {
  if (!Array.isArray(faq)) return "";
  return faq
    .map((q) => {
      const o = (q ?? {}) as Record<string, unknown>;
      return [texte(o.question), texte(o.answer)].filter(Boolean).join(" ");
    })
    .filter(Boolean)
    .join("\n");
}

export function empreinteTexte(
  titre: string,
  corpsHtml: string,
  extra: ChampsEmpreinte = {},
): string {
  const morceaux = [
    titre,
    corpsHtml,
    extra.metaDescription ?? "",
    extra.directAnswer ?? "",
    extra.keyTakeaway ?? "",
    extra.metaTitle ?? "",
    extra.faq ?? "",
  ];
  return createHash("sha256").update(morceaux.join("\u0000")).digest("hex");
}

/** `null` si la sortie n'a pas de corps exploitable. */
export function empreinteSortie(sortie: unknown): string | null {
  if (typeof sortie !== "object" || sortie === null || Array.isArray(sortie)) return null;
  const s = sortie as Record<string, unknown>;
  const corps = texte(s.bodyHtml);
  if (!corps) return null;
  return empreinteTexte(texte(s.title), corps, {
    metaDescription: texte(s.metaDescription),
    directAnswer: texte(s.directAnswer),
    keyTakeaway: texte(s.keyTakeaway),
    metaTitle: texte(s.metaTitle),
    faq: texteFaq(s.faq),
  });
}

/** Empreinte écrite dans l'enveloppe `ContentQualityVerdict.criteres` ; `null` si absente (ancien verdict). */
export function empreinteDuVerdict(criteres: unknown): string | null {
  if (typeof criteres !== "object" || criteres === null || Array.isArray(criteres)) return null;
  const e = (criteres as Record<string, unknown>).empreinte;
  return typeof e === "string" && e.length > 0 ? e : null;
}
