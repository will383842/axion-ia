/**
 * « Approuver quand même » (C52, décision de Will du 22/12/2026) : l'admin approuve ET publie en
 * ignorant TOUTE la porte qualité (forme ET fond). Module pur, partagé par l'action de la console
 * (`approveReviewEnForcant`) et par le worker de publication, pour que le worker ne re-bloque pas.
 *
 * Trace : dans `reviewNotes` (champ existant, aucune migration). Ce n'est PAS une dérogation de
 * l'interdit de doctrine de surface (marque, droit, prix…) : il reste vérifié, voir l'action.
 *
 * AUD-L7 : un motif écrit est obligatoire, et un fait CONTREDIT par la vérification des faits ferme
 * le forçage (le texte doit d'abord être corrigé). Forme, apport et doublon restent contournables.
 */

import { z } from "zod";

export const MOTIF_FORCAGE_MIN = 10;
export const MOTIF_FORCAGE_MAX = 500;
export const MESSAGE_MOTIF_FORCAGE = `Écrivez le motif : entre ${MOTIF_FORCAGE_MIN} et ${MOTIF_FORCAGE_MAX} caractères.`;

export const SchemaMotifForcage = z
  .string({ message: MESSAGE_MOTIF_FORCAGE })
  .trim()
  .min(MOTIF_FORCAGE_MIN, MESSAGE_MOTIF_FORCAGE)
  .max(MOTIF_FORCAGE_MAX, MESSAGE_MOTIF_FORCAGE);

const obj = (v: unknown): Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const liste = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.map(obj) : []);
const texte = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

/**
 * Faits que la vérification AVANT publication a marqués contredits, lus dans
 * `outputJsonRaw.barrieresRelecture` : `fact-check-claude` (statut « refutee » ou compte
 * `contredites`), `fidelite-kb` (nature « contradictoire ») et `fidelite-llm` (statut
 * « contradiction »). Un fait non vérifié ou non étayé n'est pas contredit.
 * Après publication, les contradictions sont dans `FactCheckClaim` : voir l'action.
 */
export function faitsContredits(sortie: unknown): string[] {
  const faits: string[] = [];
  for (const barriere of liste(obj(sortie).barrieresRelecture)) {
    const d = obj(barriere.detail);
    const avant = faits.length;
    let annonces = 0;
    if (barriere.code === "fact-check-claude") {
      for (const c of liste(d.constats)) {
        if (c.statut === "refutee") faits.push(texte(c.affirmation));
      }
      annonces = typeof d.contredites === "number" ? d.contredites : 0;
    } else if (barriere.code === "fidelite-kb") {
      for (const c of liste(d.constats)) {
        if (c.nature === "contradictoire") faits.push(texte(c.phrase) || texte(c.affirmation));
      }
      annonces = typeof d.contradictoires === "number" ? d.contradictoires : 0;
    } else if (barriere.code === "fidelite-llm" && d.statut === "contradiction") {
      for (const c of liste(d.citations)) faits.push(texte(c.extraitArticle));
      annonces = 1;
    }
    // Contradiction annoncée sans le détail de la phrase : on refuse quand même.
    if (annonces > 0 && faits.length === avant) faits.push(texte(barriere.libelle));
  }
  return [...new Set(faits.map((f) => f || "affirmation non précisée"))];
}

/** Message du refus : dit quel fait est contredit (3 au plus, chacun raccourci). */
export function messageFaitsContredits(faits: ReadonlyArray<string>): string {
  const cites = faits
    .slice(0, 3)
    .map((f) => `« ${f.length > 200 ? `${f.slice(0, 200)}…` : f} »`)
    .join(" ; ");
  const reste = faits.length > 3 ? ` (et ${faits.length - 3} autre(s))` : "";
  return `Forçage refusé : la vérification des faits contredit ${cites}${reste}. Corrigez d'abord le texte.`;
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
