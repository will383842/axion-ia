/**
 * Alertes de VALEUR (P-mesure-4) — DÉTECTEURS PURS, aucun accès base, réseau ni variable
 * d'environnement. Trois signaux que le seuil unique sur le total (`alertesChute`) ne voit pas :
 *   1. un motif d'exclusion qui grossit (+20 % d'une semaine à l'autre ET +50 adresses) ;
 *   2. les 404 relevées par les sondes, en hausse de plus de 30 % sur 7 jours (404 voulues exclues) ;
 *   3. un gabarit de page dont les clics des 7 derniers jours baissent de 30 % contre les 28 d'avant.
 *
 * Règle d'or de ce module : une donnée `null` (illisible, absente) ne produit JAMAIS d'alerte.
 * Chaque alerte peut porter l'intervalle de SHA des deux dernières mises en ligne (P-mesure-1) :
 * « coïncide avec », jamais « causée par ».
 * Aucune requête de recherche, aucune donnée personnelle : des codes de motif, des gabarits, des nombres.
 */
import { alertesMotifs } from "../ecran/tendances-indexation";
import { classer404 } from "../registres/404-voulues";
import { libelleMotif } from "../motifs";
import type { Alerte } from "./detecteurs";

/** Un motif d'exclusion grossit d'au moins ce nombre d'adresses… */
export const ECART_MIN_MOTIF = 50;
/** 404 : hausse (7 j contre les 7 j d'avant) au-delà de cette proportion. */
export const SEUIL_HAUSSE_404 = 0.3;
/** Sous ce nombre de 404 la semaine d'avant, une « hausse » n'est que du bruit. */
export const PLANCHER_404 = 10;
/** Gabarit : baisse des clics (7 j contre la moyenne hebdomadaire des 28 j d'avant). */
export const SEUIL_BAISSE_GABARIT = 0.3;
/** Clics hebdomadaires de référence minimaux pour qu'un gabarit soit jugé. */
export const PLANCHER_CLICS_GABARIT = 30;
/** La Search Console publie avec 2-3 jours de retard : la fenêtre « 7 j » s'arrête 3 jours avant. */
export const RETARD_GSC_JOURS = 3;

const MS_JOUR = 86_400_000;
const pct = (n: number): string => `${Math.round(n * 100)} %`;
const jourIso = (t: number): string => new Date(t).toISOString().slice(0, 10);

/** Fragment « SHA a..b » (deux dernières mises en ligne réussies), ou `""` si le journal est vide. */
export function intervalleSha(shas: ReadonlyArray<string> | null): string {
  if (!shas || shas.length === 0) return "";
  const court = (s: string): string => s.slice(0, 7);
  const dernier = shas[shas.length - 1]!;
  const avant = shas.length > 1 ? shas[shas.length - 2]! : null;
  return avant === null ? ` SHA ..${court(dernier)}.` : ` SHA ${court(avant)}..${court(dernier)}.`;
}

export interface MotifJourLu {
  /** AAAA-MM-JJ. */
  readonly date: string;
  readonly motif: string;
  readonly nombre: number;
}

function sommeParMotif(
  lignes: ReadonlyArray<MotifJourLu>,
  date: string,
): Record<string, number> | null {
  const delaDate = lignes.filter((l) => l.date === date);
  if (delaDate.length === 0) return null;
  const somme: Record<string, number> = {};
  for (const l of delaDate) somme[l.motif] = (somme[l.motif] ?? 0) + l.nombre;
  return somme;
}

/** Motif d'exclusion : dernier jour relevé contre le jour exactement 7 jours avant. Réutilise `alertesMotifs`. */
export function alertesMotifExclusion(
  lignes: ReadonlyArray<MotifJourLu> | null,
  intervalle = "",
): Alerte[] {
  if (!lignes || lignes.length === 0) return [];
  const dernier = lignes.reduce((m, l) => (l.date > m ? l.date : m), "");
  const t = Date.parse(dernier);
  if (!Number.isFinite(t)) return [];
  const apres = sommeParMotif(lignes, dernier);
  const avant = sommeParMotif(lignes, jourIso(t - 7 * MS_JOUR));
  return alertesMotifs(avant, apres, ECART_MIN_MOTIF).map((m) => ({
    cle: `valeur-motif:${m.motif}`,
    titre: `Le motif d'exclusion « ${libelleMotif(m.motif)} » grossit`,
    quoi: `${m.apres} adresses au lieu de ${m.avant} la semaine d'avant (+${pct((m.apres - m.avant) / m.avant)}).${intervalle}`,
    action:
      "Ouvrir l'onglet Indexation, regarder les exemples de ce motif, puis vérifier la dernière mise en ligne (robots, canoniques, noindex).",
  }));
}

export interface Url404Lue {
  readonly adresse: string;
  /** Date du dernier relevé de ce statut 404. */
  readonly vueLe: Date;
}

/** 404 relevées en hausse de plus de 30 % sur 7 jours ; les 404 voulues (registre P-ia-8) sont écartées. */
export function alertes404Hausse(
  urls: ReadonlyArray<Url404Lue> | null,
  maintenant: Date,
  intervalle = "",
): Alerte[] {
  if (!urls) return [];
  const t = maintenant.getTime();
  let courant = 0;
  let precedent = 0;
  for (const u of urls) {
    if (classer404(u.adresse, {}).voulue) continue;
    const age = t - u.vueLe.getTime();
    if (age < 0) continue;
    if (age <= 7 * MS_JOUR) courant += 1;
    else if (age <= 14 * MS_JOUR) precedent += 1;
  }
  if (precedent < PLANCHER_404) return [];
  if (courant <= precedent * (1 + SEUIL_HAUSSE_404)) return [];
  return [
    {
      cle: "valeur-404",
      titre: "Les pages introuvables (404) sont en hausse",
      quoi: `${courant} adresses relevées en 404 sur 7 jours contre ${precedent} les 7 jours d'avant (+${pct((courant - precedent) / precedent)}), hors 404 voulues.${intervalle}`,
      action:
        "Ouvrir l'onglet Exploration, repérer le gabarit touché, puis vérifier la dernière mise en ligne (routes, redirections, sitemaps).",
    },
  ];
}

export interface ClicsGabaritJour {
  readonly typePage: string | null;
  /** AAAA-MM-JJ. */
  readonly jour: string;
  readonly clics: number;
}

/** Clics par gabarit (`GscPageJour.typePage`) : 7 j contre la moyenne hebdomadaire des 28 j précédents. */
export function alertesBaisseGabarit(
  lignes: ReadonlyArray<ClicsGabaritJour> | null,
  maintenant: Date,
  intervalle = "",
): Alerte[] {
  if (!lignes || lignes.length === 0) return [];
  const fin = maintenant.getTime() - RETARD_GSC_JOURS * MS_JOUR;
  const debut7 = jourIso(fin - 6 * MS_JOUR);
  const fin7 = jourIso(fin);
  const debut28 = jourIso(fin - 34 * MS_JOUR);
  const fin28 = jourIso(fin - 7 * MS_JOUR);
  const cumul = new Map<string, { sept: number; vingtHuit: number }>();
  for (const l of lignes) {
    if (l.typePage === null || l.typePage === "") continue;
    const c = cumul.get(l.typePage) ?? { sept: 0, vingtHuit: 0 };
    if (l.jour >= debut7 && l.jour <= fin7) c.sept += l.clics;
    else if (l.jour >= debut28 && l.jour <= fin28) c.vingtHuit += l.clics;
    cumul.set(l.typePage, c);
  }
  const sortie: Alerte[] = [];
  for (const [typePage, c] of [...cumul].sort((a, b) => a[0].localeCompare(b[0]))) {
    const reference = c.vingtHuit / 4;
    if (reference < PLANCHER_CLICS_GABARIT) continue;
    const baisse = (reference - c.sept) / reference;
    if (baisse < SEUIL_BAISSE_GABARIT) continue;
    sortie.push({
      cle: `valeur-gabarit:${typePage}`,
      titre: `Les clics du gabarit « ${typePage} » baissent`,
      quoi: `${c.sept} clics sur 7 jours contre ${Math.round(reference)} en moyenne par semaine sur les 28 jours d'avant (-${pct(baisse)}).${intervalle}`,
      action:
        "Ouvrir l'onglet Google, regarder les pages de ce gabarit qui baissent, puis comparer avec la dernière mise en ligne.",
    });
  }
  return sortie;
}
