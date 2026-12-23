/**
 * « Approuver quand même » (C52, décision de Will du 22/12/2026) : l'admin approuve ET publie en
 * ignorant TOUTE la porte qualité (forme ET fond). Module pur, partagé par l'action de la console
 * (`approveReviewEnForcant`) et par le worker de publication, pour que le worker ne re-bloque pas.
 *
 * Trace : date dans `reviewNotes` ; motif, personne et date dans le journal d'activité (aucune
 * migration). Ce n'est PAS une dérogation de l'interdit de doctrine de surface (marque, droit,
 * prix…), ni d'un fait CONTREDIT par la vérification : les deux restent refusés, voir l'action.
 */

import { z } from "zod";

export const MOTIF_APPROBATION_MIN = 10;
export const MOTIF_APPROBATION_MAX = 500;

/** AUD-L7 — motif obligatoire, espaces de début et de fin non comptés. */
export const MotifApprobationForceeSchema = z
  .string()
  .trim()
  .min(MOTIF_APPROBATION_MIN)
  .max(MOTIF_APPROBATION_MAX);

export const MESSAGE_MOTIF_FORCAGE = `Écrivez le motif (de ${MOTIF_APPROBATION_MIN} à ${MOTIF_APPROBATION_MAX} caractères) : sans lui, « Approuver quand même » n'est pas possible.`;

const obj = (v: unknown): Record<string, unknown> | null =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

/**
 * Affirmations contredites notées dans la sortie du job par la vérification AVANT publication
 * (barrière `fact-check-claude` : constats `refutee`, ou compteur `contredites` > 0).
 */
export function faitsContreditsDeLaSortie(sortie: unknown): string[] {
  const barrieres = obj(sortie)?.barrieresRelecture;
  const faits: string[] = [];
  for (const b of Array.isArray(barrieres) ? barrieres.map(obj) : []) {
    if (b?.code !== "fact-check-claude") continue;
    const d = obj(b.detail);
    const constats = Array.isArray(d?.constats) ? d.constats.map(obj) : [];
    const refutes = constats.filter((c) => c?.statut === "refutee");
    for (const c of refutes) {
      faits.push(typeof c?.affirmation === "string" ? c.affirmation : "affirmation non précisée");
    }
    if (refutes.length === 0 && typeof d?.contredites === "number" && d.contredites > 0) {
      faits.push("affirmation non précisée");
    }
  }
  return faits;
}

/** Refus lisible qui cite le fait contredit (court : le message de la console est borné à 600). */
export function messageFaitsContredits(faits: ReadonlyArray<string>): string {
  const premier = faits[0] ?? "";
  const cite = premier.length > 250 ? `${premier.slice(0, 250)}…` : premier;
  const autres = faits.length > 1 ? ` (et ${faits.length - 1} autre(s))` : "";
  return `Approbation refusée : la vérification des faits a contredit « ${cite} »${autres}. Corrigez d'abord le texte.`;
}

export const MARQUEUR_APPROBATION_FORCEE = "Approuvé en forçant par l'admin le ";

/** Texte écrit dans `reviewNotes` : « Approuvé en forçant par l'admin le 22/12/2026 ». */
export function notesApprobationForcee(le: Date): string {
  const jour = String(le.getUTCDate()).padStart(2, "0");
  const mois = String(le.getUTCMonth() + 1).padStart(2, "0");
  return `${MARQUEUR_APPROBATION_FORCEE}${jour}/${mois}/${le.getUTCFullYear()}`;
}

/**
 * Vrai si la publication d'une fiche doit ignorer la porte qualité : une personne a approuvé
 * (`reviewedBy`) ET le job porte `forcer: true`. Jamais sans approbation humaine.
 *
 * Le texte de `reviewNotes` n'est PAS une preuve : le champ « notes » d'`approveReview` est libre,
 * donc la trace y est fabricable (relecture Opus de #4462). Un rattrapage qui reconstruit le job
 * sans le drapeau ne bénéficie donc pas du forçage : c'est l'échec sûr.
 */
export function estApprobationForcee(p: {
  forcer?: boolean | null;
  reviewedBy: string | null | undefined;
  reviewNotes?: string | null | undefined;
}): boolean {
  return Boolean(p.reviewedBy) && p.forcer === true;
}
