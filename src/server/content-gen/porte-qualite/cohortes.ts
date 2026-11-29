/**
 * Porte qualité : COHORTES (Q12, conception § 10.1, § 10.2, § 12.2 onglet 3, § 13).
 *
 * Une cohorte = les contenus publiés la même semaine (lundi → dimanche, UTC). Le worker
 * (`content-cohortes-worker.ts`) écrit un instantané par semaine dans `porte_cohortes` ; l'écran
 * de console le relit TEL QUEL (§ 12.1) et n'a aucune vérité propre.
 *
 * Ce module est PUR (ni base, ni réseau, ni horloge implicite). Il ne lit la Search Console
 * que par les lignes déjà ingérées par le pilotage (P4/P5) : une table absente, une fenêtre
 * incomplète ou une inspection manquante rend la mesure « indisponible » (`null`), jamais 0.
 *
 * Aucun quota, aucun minimum : une semaine à zéro publication est une cohorte normale.
 */

import { VERSION_PORTE } from "./reglages";
import type { Source } from "./types";

/** Interrupteur du worker, ÉTEINT par défaut : seul `"true"` EXACT l'allume. */
export const DRAPEAU_COHORTES = "CONTENT_PORTE_COHORTES";
/** Interrupteur maître de la porte (Q10) : il n'allume PAS les cohortes, qui ont leur drapeau. */
export const DRAPEAU_PORTE_QUALITE = "CONTENT_PORTE_QUALITE";

/** Horizons d'indexation de l'écran (§ 12.2). */
export const HORIZONS_JOURS = [7, 14, 28] as const;
export type HorizonJours = (typeof HORIZONS_JOURS)[number];

/**
 * Nombre de semaines COMPLÈTES recalculées à chaque passage. Une cohorte vieillit : J7, J14 et
 * J28 ne sont lisibles que plusieurs semaines après sa publication, et la Search Console a
 * ~3 jours de retard. Six semaines laissent une semaine de marge à la plus ancienne.
 */
export const SEMAINES_RECALCULEES = 6;
/** Même tolérance que le suivi C12 : une inspection à ±2 jours de l'échéance parle encore pour elle. */
export const TOLERANCE_INSPECTION_JOURS = 2;
/** Fenêtre d'impressions : les 28 premiers jours de CHAQUE contenu (§ 10.2). */
export const FENETRE_IMPRESSIONS_JOURS = 28;

const JOUR_MS = 86_400_000;

/** L'environnement est TOUJOURS passé par l'appelant : ce module n'a aucune E/S. */
export function cohortesActives(env: Readonly<Record<string, string | undefined>>): boolean {
  return env[DRAPEAU_COHORTES] === "true";
}

export const jourUtc = (d: Date): Date =>
  new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

export const ajouterJours = (d: Date, n: number): Date => new Date(d.getTime() + n * JOUR_MS);

/** Lundi 00:00 UTC de la semaine contenant `d` (dimanche appartient à la semaine précédente). */
export function lundiDeSemaine(d: Date): Date {
  const jour = jourUtc(d);
  const decalage = (jour.getUTCDay() + 6) % 7; // lundi = 0
  return ajouterJours(jour, -decalage);
}

/** Bornes d'une semaine : lundi inclus, lundi suivant exclu. */
export function bornesSemaine(semaine: Date): { debut: Date; finExclue: Date } {
  const debut = lundiDeSemaine(semaine);
  return { debut, finExclue: ajouterJours(debut, 7) };
}

/**
 * Semaines COMPLÈTES à recalculer, de la plus ancienne à la plus récente. La semaine en cours
 * est exclue : elle n'est pas terminée, et ses horizons ne sont pas mesurables.
 */
export function semainesARecalculer(
  maintenant: Date,
  nombre: number = SEMAINES_RECALCULEES,
): Date[] {
  const lundiCourant = lundiDeSemaine(maintenant);
  const semaines: Date[] = [];
  for (let i = nombre; i >= 1; i--) semaines.push(ajouterJours(lundiCourant, -7 * i));
  return semaines;
}

// ── Entrées lues en base (formes minimales, testables sans client de base) ─────────────────

export interface ContenuCohorte {
  readonly chemin: string;
  readonly publieLe: Date;
}

export interface InspectionCohorte {
  readonly chemin: string;
  readonly inspecteLe: Date;
  readonly verdict: string | null;
}

export interface JourGscCohorte {
  readonly chemin: string;
  readonly date: Date;
  readonly impressions: number;
}

export interface VerdictCohorte {
  readonly note: number | null;
  readonly decidePar: string | null;
}

// ── Indexation à J+7, J+14, J+28 ───────────────────────────────────────────────────────────

export interface IndexationsCohorte {
  readonly j7: number | null;
  readonly j14: number | null;
  readonly j28: number | null;
}

const inspectionPass = (verdict: string | null): boolean =>
  typeof verdict === "string" && verdict.toUpperCase() === "PASS";

/**
 * État d'indexation d'un contenu à un horizon. On retient la DERNIÈRE inspection du contenu
 * au plus tard à l'échéance + 2 jours (les inspections postérieures ne parlent pas pour elle) :
 * - `true` : cette dernière inspection est un PASS ;
 * - `false` : ce n'est pas un PASS, mais elle se situe à ±2 jours de l'échéance ;
 * - `null` : échéance non atteinte, aucune inspection dans la fenêtre, ou dernière inspection
 *   non-PASS trop éloignée de l'échéance pour affirmer un NON. Un `null` rend l'horizon entier
 *   « indisponible ».
 */
function statutIndexation(
  contenu: ContenuCohorte,
  inspections: ReadonlyArray<InspectionCohorte>,
  horizon: HorizonJours,
  maintenant: Date,
): boolean | null {
  const echeance = ajouterJours(jourUtc(contenu.publieLe), horizon);
  if (jourUtc(maintenant).getTime() < echeance.getTime()) return null;
  const limite = ajouterJours(echeance, TOLERANCE_INSPECTION_JOURS).getTime();
  let derniere: InspectionCohorte | null = null;
  for (const i of inspections) {
    if (i.chemin !== contenu.chemin) continue;
    const t = jourUtc(i.inspecteLe).getTime();
    if (t > limite) continue;
    if (derniere === null || t > jourUtc(derniere.inspecteLe).getTime()) derniere = i;
  }
  if (derniere === null) return null;
  if (inspectionPass(derniere.verdict)) return true;
  const ecart = Math.abs(jourUtc(derniere.inspecteLe).getTime() - echeance.getTime()) / JOUR_MS;
  return ecart <= TOLERANCE_INSPECTION_JOURS ? false : null;
}

/**
 * Compte les contenus indexés à chaque horizon. Un seul contenu non concluant rend l'horizon
 * `null` : mieux vaut « indisponible » qu'un compte partiel présenté comme complet.
 * Une cohorte vide vaut 0 (zéro réel) à tous les horizons.
 */
export function calculerIndexations(
  contenus: ReadonlyArray<ContenuCohorte>,
  inspections: ReadonlyArray<InspectionCohorte>,
  maintenant: Date,
): IndexationsCohorte {
  const compter = (horizon: HorizonJours): number | null => {
    let total = 0;
    for (const contenu of contenus) {
      const statut = statutIndexation(contenu, inspections, horizon, maintenant);
      if (statut === null) return null;
      if (statut) total += 1;
    }
    return total;
  };
  return { j7: compter(7), j14: compter(14), j28: compter(28) };
}

// ── Impressions des 28 premiers jours ─────────────────────────────────────────────────────

/** Fenêtre commune couvrant les 28 premiers jours de TOUS les contenus de la cohorte. */
export function fenetreImpressionsCohorte(
  contenus: ReadonlyArray<ContenuCohorte>,
): { debut: Date; finExclue: Date } | null {
  if (contenus.length === 0) return null;
  let debut = jourUtc(contenus[0]?.publieLe ?? new Date(0));
  let fin = ajouterJours(debut, FENETRE_IMPRESSIONS_JOURS);
  for (const contenu of contenus) {
    const d = jourUtc(contenu.publieLe);
    const f = ajouterJours(d, FENETRE_IMPRESSIONS_JOURS);
    if (d.getTime() < debut.getTime()) debut = d;
    if (f.getTime() > fin.getTime()) fin = f;
  }
  return { debut, finExclue: fin };
}

/**
 * Somme des impressions des 28 premiers jours de chaque contenu. `fenetreComplete = false`
 * (jours Search Console non tous collectés) rend `null`, jamais un total partiel. Une fenêtre
 * complète sans aucune ligne vaut 0 (zéro réel : aucune impression).
 */
export function calculerImpressions(
  contenus: ReadonlyArray<ContenuCohorte>,
  jours: ReadonlyArray<JourGscCohorte>,
  fenetreComplete: boolean,
): number | null {
  if (!fenetreComplete) return null;
  let total = 0;
  for (const contenu of contenus) {
    const debut = jourUtc(contenu.publieLe).getTime();
    const fin = ajouterJours(jourUtc(contenu.publieLe), FENETRE_IMPRESSIONS_JOURS).getTime();
    for (const jour of jours) {
      if (jour.chemin !== contenu.chemin) continue;
      const t = jourUtc(jour.date).getTime();
      if (t < debut || t >= fin) continue;
      if (Number.isFinite(jour.impressions) && jour.impressions >= 0) total += jour.impressions;
    }
  }
  return total;
}

// ── Notes et dérogations ─────────────────────────────────────────────────────────────────

/** Moyenne arrondie à une décimale ; aucune note valide = `null` (indisponible), jamais 0. */
export function moyenneNotes(notes: ReadonlyArray<number | null>): number | null {
  const valides = notes.filter((n): n is number => typeof n === "number" && Number.isFinite(n));
  if (valides.length === 0) return null;
  const somme = valides.reduce((s, n) => s + n, 0);
  return Math.round((somme / valides.length) * 10) / 10;
}

/**
 * Nombre de verdicts décorés d'un approbateur. Table illisible (`null`) ou aucun verdict
 * (aucun contenu de la cohorte n'a été jugé) = indisponible, jamais 0.
 */
export function compterDerogations(verdicts: ReadonlyArray<VerdictCohorte> | null): number | null {
  if (verdicts === null || verdicts.length === 0) return null;
  return verdicts.filter((v) => typeof v.decidePar === "string" && v.decidePar.trim() !== "")
    .length;
}

// ── Instantané complet ───────────────────────────────────────────────────────────────────

export interface EntreeInstantaneCohorte {
  readonly semaine: Date;
  readonly maintenant: Date;
  readonly contenus: ReadonlyArray<ContenuCohorte>;
  /** `null` = table d'inspections absente ou illisible : indexation indisponible. */
  readonly inspections: ReadonlyArray<InspectionCohorte> | null;
  /** `null` = table Search Console absente ou illisible : impressions indisponibles. */
  readonly joursGsc: ReadonlyArray<JourGscCohorte> | null;
  /** Tous les jours de la fenêtre d'impressions ont été collectés (`gsc_import_runs`). */
  readonly fenetreGscComplete: boolean;
  /**
   * `null` = table des verdicts absente ou illisible : notes et dérogations indisponibles.
   * Un tableau vide (aucun contenu jugé) rend lui aussi les dérogations indisponibles.
   */
  readonly verdicts: ReadonlyArray<VerdictCohorte> | null;
}

export interface InstantaneCohorte {
  readonly semaine: Date;
  readonly publies: number;
  readonly indexes7j: number | null;
  readonly indexes14j: number | null;
  readonly indexes28j: number | null;
  readonly impressions: number | null;
  readonly noteMoyenne: number | null;
  readonly derogations: number | null;
  readonly versionPorte: string;
}

export function construireInstantane(entree: EntreeInstantaneCohorte): InstantaneCohorte {
  const indexations =
    entree.inspections === null
      ? { j7: null, j14: null, j28: null }
      : calculerIndexations(entree.contenus, entree.inspections, entree.maintenant);
  const impressions =
    entree.joursGsc === null
      ? null
      : calculerImpressions(entree.contenus, entree.joursGsc, entree.fenetreGscComplete);
  const verdicts = entree.verdicts;
  return {
    semaine: bornesSemaine(entree.semaine).debut,
    publies: entree.contenus.length,
    indexes7j: indexations.j7,
    indexes14j: indexations.j14,
    indexes28j: indexations.j28,
    impressions,
    noteMoyenne: verdicts === null ? null : moyenneNotes(verdicts.map((v) => v.note)),
    derogations: compterDerogations(verdicts),
    versionPorte: VERSION_PORTE,
  };
}

// ── Lecture de l'écran (onglet 3) ────────────────────────────────────────────────────────

export interface LigneCohorteLue {
  readonly id: string;
  readonly semaine: Date;
  readonly publies: number | null;
  readonly indexes7j: number | null;
  readonly indexes14j: number | null;
  readonly indexes28j: number | null;
  readonly impressions: number | null;
  readonly noteMoyenne: number | null;
  readonly derogations: number | null;
  readonly versionPorte: string | null;
}

export interface CohorteAffichee {
  readonly id: string;
  readonly semaine: Date;
  /** `null` = indisponible, jamais 0. */
  readonly publies: number | null;
  readonly indexes7j: number | null;
  readonly indexes14j: number | null;
  readonly indexes28j: number | null;
  readonly impressions: number | null;
  readonly noteMoyenne: number | null;
  readonly derogations: number | null;
  readonly versionPorte: string | null;
}

const entierOuNull = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;

/** Relit une ligne de `porte_cohortes` sans recalcul : `null` reste `null` (§ 12.1). */
export function lireCohorte(ligne: LigneCohorteLue): CohorteAffichee {
  return {
    id: ligne.id,
    semaine: ligne.semaine,
    publies: entierOuNull(ligne.publies),
    indexes7j: entierOuNull(ligne.indexes7j),
    indexes14j: entierOuNull(ligne.indexes14j),
    indexes28j: entierOuNull(ligne.indexes28j),
    impressions: entierOuNull(ligne.impressions),
    noteMoyenne: entierOuNull(ligne.noteMoyenne),
    derogations: entierOuNull(ligne.derogations),
    versionPorte: typeof ligne.versionPorte === "string" ? ligne.versionPorte : null,
  };
}

export interface VueCohortes {
  readonly lignes: Source<ReadonlyArray<CohorteAffichee>>;
}

export function construireVueCohortes(lignes: Source<ReadonlyArray<LigneCohorteLue>>): VueCohortes {
  if (lignes.etat === "indisponible") return { lignes };
  return { lignes: { etat: "ok", valeur: lignes.valeur.map(lireCohorte) } };
}
