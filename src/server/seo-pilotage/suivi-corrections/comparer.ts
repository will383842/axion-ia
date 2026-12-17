/**
 * Suivi des corrections à 7 et 28 jours (V4-2) : COMPARAISON PURE, 0 $ d'IA. Aucune lecture, aucune écriture.
 *
 * Une « correction » vise des adresses du site qui avaient un motif d'exclusion chez Google. Le
 * suivi regarde, 7 puis 28 jours après la mise en ligne, si ce motif a disparu. Règles :
 * - une adresse jamais inspectée depuis la mise en ligne est « inconnue », JAMAIS « corrigée » ;
 * - verdict à J+28 : « corrigée » si le motif a disparu sur au moins 90 % des adresses, « à revoir »
 *   si 90 % ne peut plus être atteint ; si seules des adresses inconnues décident, on attend J+35 ;
 * - un relevé (`j7`, `j28`) n'est écrit qu'une fois ; un verdict rendu n'est jamais recalculé.
 */

/** Actions de correction qui visent l'indexation (valeurs TEXTE de `details.action`). */
export const ACTIONS_INDEXATION = [
  "redirection_301",
  "corriger_liens",
  "retirer_du_plan",
  "enrichir_ou_fusionner",
  "corriger_proxy",
  "url_deleted",
] as const;
export type ActionIndexation = (typeof ACTIONS_INDEXATION)[number];

export const estActionIndexation = (v: unknown): v is ActionIndexation =>
  (ACTIONS_INDEXATION as ReadonlyArray<unknown>).includes(v);

export const JOURS_J7 = 7;
export const JOURS_J28 = 28;
/** Au-delà, des adresses toujours non inspectées comptent comme « pas corrigées ». */
export const JOURS_VERDICT_FORCE = 35;
export const SEUIL_CORRIGEE = 0.9;
export const ADRESSES_MAX = 200;

export type EtatAdresse = "corrigee" | "motif_present" | "inconnue";
/** `traitee` = suivi en cours ; les autres sont rendus par `decider`. `validee_gsc` est le geste de Will. */
export type EtatCorrection = "traitee" | "corrigee" | "a_revoir";

export interface ObservationAdresse {
  /** Code canonique du motif relevé (`motifs/codes.ts`), null si l'inspection n'en donne pas. */
  readonly code: string | null;
  /** Date ISO de l'inspection qui a relevé ce code. */
  readonly inspecteLe: string | null;
}

export interface Releve {
  readonly le: string;
  readonly motifsRestants: number;
  readonly adressesCorrigees: number;
}

export interface Suivi {
  /** Jour (AAAA-MM-JJ, Paris) de la mise en ligne de la correction. */
  readonly depuis: string;
  readonly motif?: string | null;
  readonly j7?: Releve;
  readonly j28?: Releve;
  readonly verdict?: "corrigee" | "a_revoir";
}

/** Motif attendu quand la correction ne le déclare pas : seul ce que l'action dit sans ambiguïté. */
const MOTIF_PAR_ACTION: Readonly<Partial<Record<ActionIndexation, string>>> = {
  redirection_301: "redirection",
  url_deleted: "introuvable_404",
};

export function motifDeLaCorrection(
  action: ActionIndexation,
  declare: string | undefined | null,
): string | null {
  if (typeof declare === "string" && declare.length > 0) return declare;
  return MOTIF_PAR_ACTION[action] ?? null;
}

/** Jour AAAA-MM-JJ à Paris. */
export function jourParis(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

export function ajouterJours(jour: string, n: number): string {
  const t = Date.parse(`${jour}T00:00:00Z`) + n * 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}

/** Jours entiers écoulés entre `depuis` (jour de Paris) et aujourd'hui (jour de Paris). */
export function ageJours(depuis: string, maintenant: Date): number {
  const a = Date.parse(`${depuis}T00:00:00Z`);
  const b = Date.parse(`${jourParis(maintenant)}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

export function etatAdresse(
  obs: ObservationAdresse | null,
  motif: string | null,
  depuis: string,
): EtatAdresse {
  if (obs === null || obs.code === null || obs.inspecteLe === null) return "inconnue";
  // Une inspection d'avant la mise en ligne ne dit rien de la correction.
  if (obs.inspecteLe.slice(0, 10) < depuis) return "inconnue";
  if (motif !== null) return obs.code === motif ? "motif_present" : "corrigee";
  return obs.code === "indexe" ? "corrigee" : "motif_present";
}

function releve(le: string, etats: ReadonlyArray<EtatAdresse>): Releve {
  return {
    le,
    motifsRestants: etats.filter((e) => e === "motif_present").length,
    adressesCorrigees: etats.filter((e) => e === "corrigee").length,
  };
}

function verdictJ28(
  etats: ReadonlyArray<EtatAdresse>,
  age: number,
): "corrigee" | "a_revoir" | null {
  const total = etats.length;
  if (total === 0) return null;
  const corrigees = etats.filter((e) => e === "corrigee").length;
  const inconnues = etats.filter((e) => e === "inconnue").length;
  if (corrigees / total >= SEUIL_CORRIGEE) return "corrigee";
  // Même si toutes les adresses inconnues se révélaient corrigées, le seuil n'est plus atteignable.
  if ((corrigees + inconnues) / total < SEUIL_CORRIGEE) return "a_revoir";
  return age >= JOURS_VERDICT_FORCE ? "a_revoir" : null;
}

export interface Decision {
  readonly suivi: Suivi;
  readonly etat: EtatCorrection;
}

export function decider(
  suivi: Suivi,
  etats: ReadonlyArray<EtatAdresse>,
  maintenant: Date,
): Decision {
  const age = ageJours(suivi.depuis, maintenant);
  const aujourdhui = jourParis(maintenant);
  let prochain: Suivi = suivi;
  if (age >= JOURS_J7 && !prochain.j7) prochain = { ...prochain, j7: releve(aujourdhui, etats) };
  if (age >= JOURS_J28) {
    if (!prochain.j28) prochain = { ...prochain, j28: releve(aujourdhui, etats) };
    if (!prochain.verdict) {
      const v = verdictJ28(etats, age);
      if (v !== null) prochain = { ...prochain, verdict: v };
    }
  }
  const etat: EtatCorrection =
    prochain.verdict === "corrigee"
      ? "corrigee"
      : prochain.verdict === "a_revoir"
        ? "a_revoir"
        : "traitee";
  return { suivi: prochain, etat };
}
