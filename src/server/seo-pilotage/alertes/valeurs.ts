/**
 * Alertes de VALEUR (P-mesure-4) — DÉTECTEURS PURS, aucun accès base, réseau ni variable
 * d'environnement. Trois signaux que le seuil unique sur le total (`alertesChute`) ne voit pas :
 *   1. un motif d'exclusion qui grossit (+20 % d'une semaine à l'autre ET +50 adresses) ;
 *   2. les 404 de l'import « Pages », en hausse de plus de 30 % sur 7 jours (404 voulues exclues) ;
 *   3. un gabarit de page dont les clics des 7 derniers jours baissent de 30 % contre les 28 d'avant.
 *
 * Règle d'or de ce module : une donnée `null` (illisible, absente) ne produit JAMAIS d'alerte.
 * Chaque alerte peut porter l'intervalle de SHA des deux dernières mises en ligne (P-mesure-1) :
 * « coïncide avec », jamais « causée par ».
 * Aucune requête de recherche, aucune donnée personnelle : des codes de motif, des gabarits, des nombres.
 */
import { alertesMotifs, type AlerteMotif } from "../ecran/tendances-indexation";
import { classer404, type ContexteClassement404 } from "../registres/404-voulues";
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
  /** Un export déposé à la main ne se compare jamais au relevé quotidien de l'inspection. */
  readonly source?: string;
}

/** Les lignes, source par source : additionner deux sources ferait « grossir » tout un jour d'export. */
function parSource<T extends { readonly source?: string }>(lignes: ReadonlyArray<T>): T[][] {
  const par = new Map<string, T[]>();
  for (const l of lignes) par.set(l.source ?? "", [...(par.get(l.source ?? "") ?? []), l]);
  return [...par.values()];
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
  const motifs = (lignes ?? []).filter((l) => !HORS_MOTIFS_EXCLUSION.has(l.motif));
  // Un même motif peut grossir dans les deux sources : une seule alerte, la plus forte.
  const pires = new Map<string, AlerteMotif>();
  for (const serie of parSource(motifs)) {
    const dernier = serie.reduce((m, l) => (l.date > m ? l.date : m), "");
    const t = Date.parse(dernier);
    if (!Number.isFinite(t)) continue;
    const apres = sommeParMotif(serie, dernier);
    const avant = sommeParMotif(serie, jourIso(t - 7 * MS_JOUR));
    for (const m of alertesMotifs(avant, apres, ECART_MIN_MOTIF)) {
      const vu = pires.get(m.motif);
      if (!vu || m.apres - m.avant > vu.apres - vu.avant) pires.set(m.motif, m);
    }
  }
  return [...pires.values()].map((m) => ({
    cle: `valeur-motif:${m.motif}`,
    titre: `Le motif d'exclusion « ${libelleMotif(m.motif)} » grossit`,
    quoi: `${m.apres} adresses au lieu de ${m.avant} la semaine d'avant (+${pct((m.apres - m.avant) / m.avant)}).${intervalle}`,
    action:
      "Ouvrir l'onglet Indexation, regarder les exemples de ce motif, puis vérifier la dernière mise en ligne (robots, canoniques, noindex).",
  }));
}

/** Code canonique du motif « Introuvable (404) » de l'import « Pages » (`motifs/codes.ts`). */
export const MOTIF_404 = "introuvable_404";
/**
 * Lignes de `SeoMotifJour` qui ne sont PAS des motifs d'exclusion : les totaux de l'aperçu
 * (`indexe`, `non_indexe`) et le motif 404, jugé par son propre détecteur (404 voulues exclues).
 */
const HORS_MOTIFS_EXCLUSION: ReadonlySet<string> = new Set(["indexe", "non_indexe", MOTIF_404]);

export interface Entree404 {
  /** Effectifs quotidiens du motif « Introuvable (404) » (inspection et import « Pages »), toutes dates lues. */
  readonly serie: ReadonlyArray<{
    readonly date: string;
    readonly nombre: number;
    readonly source?: string;
  }>;
  /** Adresses du dernier export du motif 404 : celles que le registre classe « voulues » sont retirées. */
  readonly adresses: ReadonlyArray<string>;
  /** Contexte du registre (avis affichés, page indexable) ; inconnu = la 404 alerte. */
  readonly contexte: ContexteClassement404;
}

/**
 * 404 en hausse de plus de 30 % sur 7 jours (dernier jour relevé contre 7 jours avant), hors 404
 * voulues (registre P-ia-8). Une SÉRIE datée, jamais la date du dernier relevé par adresse : une
 * adresse revue chaque jour ne doit pas « quitter » la semaine d'avant. Le nombre de 404 voulues du
 * dernier export est retiré du jour J SEULEMENT : on ignore combien l'étaient sept jours avant (la
 * table ne garde que le dernier export), et les retirer aussi de J-7 ferait d'une vague NOUVELLE de
 * 404 voulues une fausse hausse. Prudent : une hausse réelle masquée par un stock stable de 404
 * voulues peut passer inaperçue ; une vague de 404 voulues n'alerte jamais.
 */
export function alertes404Hausse(e: Entree404 | null, intervalle = ""): Alerte[] {
  if (!e) return [];
  return parSource(e.serie)
    .flatMap((serie) => hausse404({ ...e, serie }, intervalle))
    .slice(0, 1);
}

/** Une seule source. */
function hausse404(e: Entree404, intervalle: string): Alerte[] {
  const dernier = e.serie.reduce((m, l) => (l.date > m ? l.date : m), "");
  const t = Date.parse(dernier);
  if (!Number.isFinite(t)) return [];
  const ilYa7 = jourIso(t - 7 * MS_JOUR);
  const somme = (date: string): number | null => {
    const l = e.serie.filter((x) => x.date === date);
    return l.length === 0 ? null : l.reduce((a, x) => a + x.nombre, 0);
  };
  const brutCourant = somme(dernier);
  const brutPrecedent = somme(ilYa7);
  if (brutCourant === null || brutPrecedent === null) return [];
  const voulues = e.adresses.filter((a) => classer404(a, e.contexte).voulue).length;
  const courant = Math.max(0, brutCourant - voulues);
  const precedent = brutPrecedent;
  if (precedent < PLANCHER_404) return [];
  if (courant <= precedent * (1 + SEUIL_HAUSSE_404)) return [];
  return [
    {
      cle: "valeur-404",
      titre: "Les pages introuvables (404) sont en hausse",
      quoi: `${courant} adresses en 404 au ${dernier} contre ${precedent} sept jours avant (+${pct((courant - precedent) / precedent)}), hors 404 voulues.${intervalle}`,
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
  // Fenêtre récente incomplète (ingestion en retard ou arrêtée) : jours manquants = clics « nuls »
  // qui feraient alerter tous les gabarits à la fois. On ne juge pas.
  const presents = new Set(lignes.map((l) => l.jour));
  for (let k = 0; k < 7; k += 1) if (!presents.has(jourIso(fin - k * MS_JOUR))) return [];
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
