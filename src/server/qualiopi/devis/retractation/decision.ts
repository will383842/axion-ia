/**
 * Règles de délai des devis — à quel devis le délai de l'article 53.2 des CGV s'applique.
 *
 * Module PUR (ni base, ni Next) : utilisable par le worker. Le relevé INSEE est la borne basse
 * d'une tranche portant sur une année passée : « 6 à 9 » ne prouve pas que l'effectif dépasse cinq
 * aujourd'hui, d'où la protection à confirmer. Effectif inconnu ou incohérent : idem.
 */

/** Où et quand le devis est signé. */
export const LIEUX_SIGNATURE = ["a_distance", "sur_place", "inconnu"] as const;
export type LieuSignature = (typeof LIEUX_SIGNATURE)[number];

export const EFFECTIF_PROTEGE_MAX = 5;
/** Plus haute borne basse INSEE qui reste à confirmer (tranche « 6 à 9 »). */
const INSEE_A_CONFIRMER_MAX = 9;

export interface EffectifConnu {
  effectif: number | null;
  /** `null` : effectif historique sans source, présumé saisi (comme le relevé INSEE du client). */
  source: "saisie" | "insee" | null;
}

export interface FaitsDecision extends EffectifConnu {
  /** `null` : question sans réponse, traitée comme « je ne sais pas ». */
  lieu: LieuSignature | null;
  /** Devis remis lors d'un rendez-vous : force « sur place ». */
  remisEnRendezVous?: boolean;
}

export interface Decision {
  protege: boolean;
  /** La protection repose sur un effectif inconnu ou incertain. */
  aConfirmer: boolean;
  /** Lieu retenu. */
  lieu: LieuSignature;
}

export function deciderRetractation(faits: FaitsDecision): Decision {
  const lieu: LieuSignature = faits.remisEnRendezVous ? "sur_place" : (faits.lieu ?? "inconnu");
  const rend = (protege: boolean, aConfirmer: boolean): Decision => ({ protege, aConfirmer, lieu });

  if (lieu === "a_distance") return rend(false, false);
  const n = faits.effectif;
  if (n === null || !Number.isInteger(n) || n < 0) return rend(true, true);
  if (n <= EFFECTIF_PROTEGE_MAX) return rend(true, false);
  if (faits.source === "insee" && n <= INSEE_A_CONFIRMER_MAX) return rend(true, true);
  return rend(false, false);
}
