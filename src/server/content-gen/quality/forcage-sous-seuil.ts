/**
 * « Publier malgré le score » (décision de Will, 2026-12-17) : décision PURE, sans accès base.
 *
 * Un article en relecture dont la note qualité est SOUS le seuil minimum de la boucle peut être
 * approuvé par un super_admin, un seul à la fois, avec un motif écrit et une case de confirmation.
 * C'est une approbation humaine ordinaire (même file de publication) : le worker de publication
 * rejoue TOUT (coupe-circuit, fenêtre horaire, plafond du jour, porte qualité). Ce module ne fait
 * que REFUSER plus tôt, avec une raison claire.
 *
 * REFUS ABSOLUS, jamais contournables par ce bouton :
 *  - doctrine et interdits de communication (B01) ; faits canoniques et prix (B03) ; auteur et
 *    dates (B14) ; texte caché ou consigne aux modèles (B15) : un critère en échec OU non évalué
 *    refuse, et l'absence de verdict de la porte refuse (échec fermé) ;
 *  - interdit de publication détecté dans le texte ;
 *  - vérification des faits : affirmation contredite, ou preuve absente quand elle est exigée pour
 *    ce type. Les « réserves » ont leur propre dérogation (`derogation-reserves.ts`) : elles ne se
 *    déroge pas ici.
 * Le verdict de la porte doit porter l'EMPREINTE du texte actuel (titre + corps ; sinon il
 * jugeait une autre version) : refus « verdict d'un autre texte ». Aucune date n'entre en jeu :
 * `updatedAt` du job bouge à chaque écriture du worker d'amélioration, texte inchangé ou non.
 * La porte n'écrit de verdict que si `CONTENT_PORTE_OBSERVATION` est « true » : sinon, refus
 * « aucun verdict ».
 * Le plafond de publications du jour est respecté : atteint ou illisible, on refuse.
 */

import { analyserReserves } from "../fact-check/derogation-reserves";
import {
  factCheckClaudeActif,
  factCheckClaudePasse,
} from "../fact-check/fact-check-claude-drapeau";

export const MOTIF_MIN_FORCAGE = 20;
export const MOTIF_MAX_FORCAGE = 1000;
export const CLE_FORCAGE_SOUS_SEUIL = "forcageSousSeuil";
/** Critères de la porte qui ne se dérogent jamais ici. */
export const CRITERES_REFUS_ABSOLUS: ReadonlyArray<string> = ["B01", "B03", "B14", "B15"];

export interface ForcageSousSeuil {
  readonly par: string;
  readonly parEmail: string;
  readonly motif: string;
  readonly le: string;
  readonly score: number;
  readonly seuilMin: number;
}

export type CodeRefusForcage =
  | "role"
  | "confirmation"
  | "motif"
  | "score"
  | "doctrine"
  | "interdit"
  | "porte"
  | "faits"
  | "plafond";

export type DecisionForcage =
  | { readonly ok: true; readonly forcage: ForcageSousSeuil; readonly sortie: unknown }
  | { readonly ok: false; readonly code: CodeRefusForcage; readonly raison: string };

export interface EntreeForcage {
  readonly role: string;
  readonly userId: string;
  readonly email: string;
  readonly motif: string;
  readonly confirme: boolean;
  readonly maintenant: Date;
  readonly contentType: string;
  readonly score: number | null;
  readonly seuilMin: number;
  readonly sortie: unknown;
  readonly doctrineCheckPassed: boolean | null;
  /** Fautes de surface (interdits de publication) déjà calculées sur la sortie fraîche. */
  readonly fautesSurface: number;
  /** Critères du dernier verdict de la porte (`ContentQualityVerdict.criteres`), `null` = aucun verdict. */
  readonly criteresPorte: unknown;
  /** Empreinte du texte jugé par le dernier verdict ; `null` = verdict sans empreinte. */
  readonly empreinteVerdict: string | null;
  /** Empreinte du texte actuel (sortie relue dans la transaction) ; `null` = sortie sans corps. */
  readonly empreinteActuelle: string | null;
  /** Plafond du jour et publications déjà faites ; `null` = illisible. */
  readonly plafond: { readonly plafond: number; readonly publies: number } | null;
  readonly env?: Readonly<Record<string, string | undefined>>;
}

const refus = (code: CodeRefusForcage, raison: string): DecisionForcage => ({
  ok: false,
  code,
  raison,
});

/** Statuts par identifiant ; `null` si la forme n'est pas celle d'une liste de critères. */
function statutsCriteres(criteres: unknown): Map<string, string> | null {
  // Le verdict stocké est une enveloppe `{ titre, empreinte, criteres: [...] }` ; la liste nue reste admise.
  const liste =
    typeof criteres === "object" && criteres !== null && !Array.isArray(criteres)
      ? (criteres as Record<string, unknown>).criteres
      : criteres;
  if (!Array.isArray(liste)) return null;
  const m = new Map<string, string>();
  for (const c of liste) {
    if (typeof c !== "object" || c === null) return null;
    const { id, statut } = c as Record<string, unknown>;
    if (typeof id !== "string" || typeof statut !== "string") return null;
    m.set(id, statut);
  }
  return m;
}

export function evaluerForcageSousSeuil(a: EntreeForcage): DecisionForcage {
  if (a.role !== "super_admin") return refus("role", "Réservé au rôle super_admin.");
  if (!a.userId.trim()) return refus("role", "Personne non identifiée.");
  if (a.confirme !== true) return refus("confirmation", "Confirmation à cocher obligatoire.");
  const motif = (a.motif ?? "").trim();
  if (motif.length < MOTIF_MIN_FORCAGE || motif.length > MOTIF_MAX_FORCAGE) {
    return refus(
      "motif",
      `Le motif est obligatoire : entre ${MOTIF_MIN_FORCAGE} et ${MOTIF_MAX_FORCAGE} caractères.`,
    );
  }
  if (a.score === null || !Number.isFinite(a.score)) {
    return refus("score", "Note qualité inconnue : rien à déroger.");
  }
  if (a.score >= a.seuilMin) {
    return refus(
      "score",
      `La note (${a.score}) n'est pas sous le seuil minimum (${a.seuilMin}) : utilisez l'approbation ordinaire.`,
    );
  }
  if (a.doctrineCheckPassed !== true) {
    return refus("doctrine", "Contrôle doctrine non réussi (B01) : refus absolu.");
  }
  if (a.fautesSurface > 0) {
    return refus("interdit", "Interdit de publication dans le texte : refus absolu.");
  }
  if (a.criteresPorte === null || a.criteresPorte === undefined) {
    return refus(
      "porte",
      "Aucun verdict de la porte qualité : B01, B03, B14 et B15 ne peuvent pas être vérifiés, refus.",
    );
  }
  if (
    a.empreinteVerdict === null ||
    a.empreinteActuelle === null ||
    a.empreinteVerdict !== a.empreinteActuelle
  ) {
    return refus(
      "porte",
      "Le verdict de la porte ne correspond pas au texte actuel (modifié depuis, ou verdict sans empreinte). Attendez le nouveau verdict, puis réessayez.",
    );
  }
  const statuts = statutsCriteres(a.criteresPorte);
  if (!statuts) return refus("porte", "Verdict de la porte illisible : refus.");
  for (const id of CRITERES_REFUS_ABSOLUS) {
    if (statuts.get(id) !== "ok") {
      return refus(
        "porte",
        `Critère ${id} non réussi (${statuts.get(id) ?? "absent"}) : refus absolu.`,
      );
    }
  }
  const echecs = [...statuts].filter(([, s]) => s === "echec").map(([id]) => id);
  if (echecs.length > 0) {
    return refus("porte", `Critère(s) de la porte en échec : ${echecs.join(", ")}.`);
  }
  if (analyserReserves(a.sortie).etat === "contredite") {
    return refus("faits", "Une affirmation est contredite : refus absolu.");
  }
  if (factCheckClaudeActif(a.contentType, a.env) && !factCheckClaudePasse(a.sortie)) {
    return refus(
      "faits",
      "Vérification des faits non réussie : refus (les réserves ont leur propre dérogation).",
    );
  }
  if (a.plafond === null) return refus("plafond", "Plafond de publications du jour illisible.");
  if (a.plafond.publies >= a.plafond.plafond) {
    return refus("plafond", `Plafond de publications du jour atteint (${a.plafond.plafond}).`);
  }
  const forcage: ForcageSousSeuil = {
    par: a.userId,
    parEmail: a.email,
    motif,
    le: a.maintenant.toISOString(),
    score: a.score,
    seuilMin: a.seuilMin,
  };
  const sortie =
    typeof a.sortie === "object" && a.sortie !== null && !Array.isArray(a.sortie)
      ? { ...(a.sortie as Record<string, unknown>), [CLE_FORCAGE_SOUS_SEUIL]: forcage }
      : { [CLE_FORCAGE_SOUS_SEUIL]: forcage };
  return { ok: true, forcage, sortie };
}

export function resumeForcage(f: ForcageSousSeuil): string {
  return `Publié malgré le score (${f.score} sous le seuil ${f.seuilMin}) par ${f.parEmail || f.par} le ${f.le} : ${f.motif}`;
}
