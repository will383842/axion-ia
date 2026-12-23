/**
 * Réserve de besoins (R1, C11) : validation et mise en forme des lignes `ContenuBesoin`.
 *
 * Module PUR (aucune entrée-sortie) : il reçoit des besoins déjà classés par R1 ou une question
 * saisie à la main, et rend la ligne à écrire. La lecture et l'écriture Prisma sont dans
 * `reserve-besoins-io.ts`.
 *
 * Règles :
 *  - une question est reprise telle quelle, jamais inventée ; une question vide ou trop courte
 *    ne fait pas un besoin ;
 *  - aucune donnée personnelle (e-mail, téléphone, civilité + nom) n'entre dans la réserve :
 *    elle peut alimenter un prompt (RGPD, conception § 3 R1) ;
 *  - les règles de marque du dépôt s'appliquent aussi à la saisie (aucune ville comme seule zone d'action,
 *    aucun lien de réservation, etc.) ;
 *  - deux questions identiques à la normalisation près ne créent qu'une ligne.
 */

import { z } from "zod";
import { normaliserRequete } from "../strategie/carte-requetes";
import { verifierReglesMarque } from "./roles/commun";
import { contientDonneePersonnelle, type BesoinPropose } from "./roles/chercheur-besoins";

export const STATUTS_BESOIN = ["nouveau", "en_brief", "couvert", "ecarte"] as const;
export type StatutBesoin = (typeof STATUTS_BESOIN)[number];

export const STATUT_NOUVEAU: StatutBesoin = "nouveau";

/** Source d'une question de dirigeant saisie à la main (liste courte relue, § 3 R1 source 4). */
export const SOURCE_SAISIE_MANUELLE = "dirigeant-pme";
export const REFERENCE_SAISIE_MANUELLE = "saisie manuelle";

export const QUESTION_MIN = 8;
export const QUESTION_MAX = 300;
export const REFERENCE_MAX = 500;

export interface QuestionDirigeantValidee {
  readonly question: string;
  readonly reference: string | null;
}

export type RaisonRefusQuestion =
  | "vide"
  | "trop_courte"
  | "trop_longue"
  | "reference_invalide"
  | "donnee_personnelle"
  | "regle_de_marque";

export type ValidationQuestion =
  | { readonly ok: true; readonly valeur: QuestionDirigeantValidee }
  | { readonly ok: false; readonly raison: RaisonRefusQuestion };

const entreeSchema = z
  .object({
    question: z.string(),
    reference: z.string().nullish(),
  })
  .strict();

/**
 * Montant en euros dans une saisie : le prix n'a pas sa place dans la réserve, qui alimente
 * les prompts et les briefs (règles de marque). « €490 » et « 1500 euros » sont visés aussi.
 */
const RE_PRIX_EUROS = /(?<![\p{L}\p{N}])\d[\d\s.,]{0,12}(?:€|euros?\b|eur\b)|€\s?\d/iu;

/**
 * Valide une question de dirigeant avant écriture. Ne lève jamais : rend un code stable, que
 * l'appelant traduit en message. La question est rognée ; une référence absente vaut `null`.
 */
export function validerQuestionDirigeant(brut: unknown): ValidationQuestion {
  const lu = entreeSchema.safeParse(brut);
  if (!lu.success) return { ok: false, raison: "vide" };
  const question = lu.data.question.trim();
  if (question.length === 0) return { ok: false, raison: "vide" };
  if (question.length < QUESTION_MIN) return { ok: false, raison: "trop_courte" };
  if (question.length > QUESTION_MAX) return { ok: false, raison: "trop_longue" };

  const reference = lu.data.reference?.trim() ?? "";
  if (reference.length > REFERENCE_MAX) return { ok: false, raison: "reference_invalide" };

  const texte = `${question}\n${reference}`;
  if (contientDonneePersonnelle(texte)) return { ok: false, raison: "donnee_personnelle" };
  if (verifierReglesMarque(texte).length > 0 || RE_PRIX_EUROS.test(texte))
    return { ok: false, raison: "regle_de_marque" };

  return {
    ok: true,
    valeur: { question, reference: reference.length > 0 ? reference : null },
  };
}

/** Ligne `ContenuBesoin` prête à écrire (colonnes du modèle Prisma, rien de plus). */
export interface LigneReserve {
  readonly question: string;
  /** information | comparaison | decision ; null pour une saisie manuelle non classée. */
  readonly intention: string | null;
  readonly source: string;
  readonly sourceRef: string | null;
  /** Force du signal ; null = inconnue, jamais 0. */
  readonly forceSignal: number | null;
  readonly statut: StatutBesoin;
  readonly urlCouverte: string | null;
  readonly observeLe: Date | null;
}

/** Besoin classé par R1 → ligne de réserve. Un besoin « couvert » reste tracé comme tel. */
export function ligneDepuisBesoin(besoin: BesoinPropose, observeLe: Date): LigneReserve {
  return {
    question: besoin.question.trim(),
    intention: besoin.intention,
    source: besoin.source,
    sourceRef: besoin.sourceRef.trim() || null,
    forceSignal: besoin.force,
    statut: besoin.statut,
    urlCouverte: besoin.urlCouverte,
    observeLe,
  };
}

/** Saisie manuelle validée → ligne de réserve, sans passer par un modèle. */
export function ligneDepuisQuestionDirigeant(
  question: QuestionDirigeantValidee,
  observeLe: Date,
): LigneReserve {
  return {
    question: question.question,
    intention: null,
    source: SOURCE_SAISIE_MANUELLE,
    sourceRef: question.reference ?? REFERENCE_SAISIE_MANUELLE,
    forceSignal: null,
    statut: STATUT_NOUVEAU,
    urlCouverte: null,
    observeLe,
  };
}

/**
 * Clé de dédoublonnage : même requête = mêmes mots, sans accents ni mots vides.
 * Une question qui ne garde aucun mot significatif rend une clé vide (non insérée).
 */
export function cleQuestion(question: string): string {
  return normaliserRequete(question);
}

export interface IgnoreeReserve {
  readonly question: string;
  readonly raison: "question_vide" | "doublon";
}

export interface NouvellesLignes {
  readonly aInserer: ReadonlyArray<LigneReserve>;
  readonly ignorees: ReadonlyArray<IgnoreeReserve>;
}

/** Filtre les lignes déjà présentes (dédoublonnage inter-passages) ou sans contenu. */
export function filtrerNouvelles(
  lignes: ReadonlyArray<LigneReserve>,
  questionsExistantes: ReadonlyArray<string>,
): NouvellesLignes {
  const vues = new Set(questionsExistantes.map(cleQuestion).filter((c) => c.length > 0));
  const aInserer: LigneReserve[] = [];
  const ignorees: IgnoreeReserve[] = [];
  for (const ligne of lignes) {
    const cle = cleQuestion(ligne.question);
    if (cle.length === 0) {
      ignorees.push({ question: ligne.question, raison: "question_vide" });
      continue;
    }
    if (vues.has(cle)) {
      ignorees.push({ question: ligne.question, raison: "doublon" });
      continue;
    }
    vues.add(cle);
    aInserer.push(ligne);
  }
  return { aInserer, ignorees };
}
