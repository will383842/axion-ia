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
 * Fiches enregistrées sans `detail` : le compte est lu dans le libellé.
 * Après publication, les contradictions sont dans `FactCheckClaim` : voir `faits-dementis.ts`.
 */
export function faitsContredits(sortie: unknown): string[] {
  const faits: string[] = [];
  for (const barriere of liste(obj(sortie).barrieresRelecture)) {
    const d = obj(barriere.detail);
    const sansDetail = Object.keys(d).length === 0;
    const libelle = texte(barriere.libelle);
    const compteDuLibelle = (motif: RegExp): number =>
      sansDetail ? Number(motif.exec(libelle)?.[1] ?? 0) : 0;
    const avant = faits.length;
    let annonces = 0;
    if (barriere.code === "fact-check-claude") {
      for (const c of liste(d.constats)) {
        if (c.statut === "refutee") faits.push(texte(c.affirmation));
      }
      annonces =
        typeof d.contredites === "number"
          ? d.contredites
          : compteDuLibelle(/(\d+) affirmation\(s\) contredite\(s\)/);
    } else if (barriere.code === "fidelite-kb") {
      for (const c of liste(d.constats)) {
        if (c.nature === "contradictoire") faits.push(texte(c.phrase) || texte(c.affirmation));
      }
      annonces =
        typeof d.contradictoires === "number"
          ? d.contradictoires
          : compteDuLibelle(/\((\d+) contredite\(s\)/);
    } else if (barriere.code === "fidelite-llm") {
      if (d.statut === "contradiction") {
        for (const c of liste(d.citations)) faits.push(texte(c.extraitArticle));
        annonces = 1;
      } else if (sansDetail && libelle.startsWith("Contredit la base")) {
        annonces = 1;
      }
    }
    // Contradiction annoncée sans le détail de la phrase : on refuse quand même.
    if (annonces > 0 && faits.length === avant) faits.push(libelle);
  }
  return [...new Set(faits.map((f) => f || "affirmation non précisée"))];
}

/** Marque d'un `detail` enregistré par la génération (lue par `analyserReserves`). */
export const ORIGINE_DETAIL_GENERATION = "generation";

/** Forme enregistrée par le worker de génération : `code`, `libelle`, et `detail` quand il existe. */
export function barrieresAPersister(
  barrieres: ReadonlyArray<{ code: string; libelle: string; detail?: Record<string, unknown> }>,
): Array<Record<string, unknown>> {
  return barrieres.map((b) => ({
    code: b.code,
    libelle: b.libelle,
    ...(b.detail ? { detail: b.detail, origine: ORIGINE_DETAIL_GENERATION } : {}),
  }));
}

/** Longueur maximale du motif de refus affiché ou consigné. */
export const DETAIL_FAITS_MAX = 500;

/** Message du refus : dit quel fait est contredit (3 au plus, chacun raccourci, 500 caractères). */
export function messageFaitsContredits(faits: ReadonlyArray<string>): string {
  const debut = "Approbation refusée : affirmation contredite par la vérification des faits : ";
  const reste = faits.length > 3 ? ` (et ${faits.length - 3} autre(s))` : "";
  const fin = `${reste}. Corrigez d'abord le texte.`;
  const cites = faits
    .slice(0, 3)
    .map((f) => `« ${f.length > 200 ? `${f.slice(0, 200)}…` : f} »`)
    .join(" ; ");
  const place = DETAIL_FAITS_MAX - debut.length - fin.length;
  return `${debut}${cites.length > place ? `${cites.slice(0, place - 3)}… »` : cites}${fin}`;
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
