/**
 * Quelles alertes le passage a-t-il PU revérifier ? Module PUR.
 *
 * Les détecteurs rendent une liste vide aussi bien pour « tout va bien » que pour « je ne sais pas ».
 * Pour clore une alerte, il faut la preuve que sa source a été relue en entier : relevé présent, frais,
 * réussi et complet. Une clé sans preuve ici ne se clôt jamais d'elle-même (sentinelle, espaces privés,
 * alertes de valeur, redirections « nouvelles », apparences, Bing, Clarity, sources de trafic).
 */
import { classerCouverture } from "../ecran/indexation";
import type { InstantaneHote } from "../hote/tache";
import { PLANCHER_REQUETES_REFUS } from "../geo/robots-ia";
import type { InstantaneApercus } from "../apercus/tache";
import { FRAICHEUR_APERCUS_JOURS } from "../apercus/alertes";
import type { RenduResultat } from "../sondes/rendu";
import type { Totaux } from "../rapport";
import {
  FENETRE_DESINDEXATION_JOURS,
  FRAICHEUR_HOTE_JOURS,
  FRAICHEUR_MOTIFS_JOURS,
  FRAICHEUR_REFUS_ROBOTS_IA_JOURS,
  FRAICHEUR_RENDU_JOURS,
  FRAICHEUR_SONDEUR_ROBOTS_JOURS,
  FRAICHEUR_SORTIES_PLAN_JOURS,
  FRAICHEUR_STATS_EXPLORATION_JOURS,
  FRAICHEUR_TITRES_JOURS,
  JOURS_MESURES_MIN,
  PLANCHER_REQUETES_GOOGLEBOT,
  type Depense,
  type DeriveCloudflareLue,
  type JournalMotifsLu,
  type LigneInspection,
  type PageEnPanne,
  type RefusRobotsIaLu,
  type RunCollecte,
  type SitemapLu,
  type SondeurRobotsLu,
  type SortiesPlanLues,
  type StatsExplorationLues,
  type TitresDescriptionsLus,
} from "./detecteurs";

export interface RelevesLus {
  readonly pages: ReadonlyArray<PageEnPanne> | null;
  readonly sitemaps: ReadonlyArray<SitemapLu> | null;
  readonly vuEnAttenteLe: Readonly<Record<string, string>>;
  readonly inspections: ReadonlyArray<LigneInspection> | null;
  readonly courante: Totaux | null;
  readonly precedente: Totaux | null;
  readonly statsExploration: StatsExplorationLues | null;
  readonly sortiesPlan: SortiesPlanLues | null;
  readonly sondeurRobots: SondeurRobotsLu | null;
  readonly refusRobotsIa: RefusRobotsIaLu | null;
  readonly deriveCloudflare: DeriveCloudflareLue | null;
  readonly runs: ReadonlyArray<RunCollecte> | null;
  readonly depense: Depense | null;
  readonly motifs: JournalMotifsLu | null;
  readonly titres: TitresDescriptionsLus | null;
  readonly hote: InstantaneHote | null;
  readonly rendu: { readonly releveLe: string; readonly rendu: RenduResultat } | null;
  readonly apercus: unknown;
}

const JOUR_MS = 86_400_000;

export function alertesRevues(r: RelevesLus, maintenant: Date): (cle: string) => boolean {
  const exactes = new Set<string>();
  const prefixes: string[] = [];
  const frais = (date: string | undefined, jours: number): boolean => {
    const t = Date.parse(date ?? "");
    return Number.isFinite(t) && maintenant.getTime() - t <= jours * JOUR_MS;
  };
  const jour = (j: string | undefined, jours: number): boolean =>
    j !== undefined && frais(`${j}T00:00:00Z`, jours);
  const clore = (...cles: string[]): void => cles.forEach((c) => exactes.add(c));

  if (r.pages) prefixes.push("page-en-panne:");
  // Plans du site : une erreur inconnue ou une attente non datée rend le relevé partiel.
  if (
    r.sitemaps &&
    r.sitemaps.length > 0 &&
    r.sitemaps.every((s) => s.erreurs !== null && (!s.enAttente || r.vuEnAttenteLe[s.chemin]))
  ) {
    prefixes.push("sitemap:");
  }
  // Désindexation : close seulement quand la dernière inspection, récente, redit « indexée ».
  const vus = new Set<string>();
  for (const l of r.inspections ?? []) {
    if (vus.has(l.chemin)) continue;
    vus.add(l.chemin);
    if (
      maintenant.getTime() - l.inspecteLe.getTime() <= FENETRE_DESINDEXATION_JOURS * JOUR_MS &&
      classerCouverture(l.verdict, l.couverture) === "indexe"
    ) {
      clore(`desindexee:${l.chemin}`);
    }
  }
  if (
    r.courante &&
    r.precedente &&
    r.courante.joursMesures >= JOURS_MESURES_MIN &&
    r.precedente.joursMesures >= JOURS_MESURES_MIN
  ) {
    clore("chute-affichages", "chute-clics");
  }
  if (
    r.statsExploration &&
    r.statsExploration.baisse !== null &&
    frais(r.statsExploration.importeLe, FRAICHEUR_STATS_EXPLORATION_JOURS)
  ) {
    clore("baisse-exploration");
  }
  const passage = r.sortiesPlan?.passage;
  if (passage?.issue === "fait" && jour(passage.jour, FRAICHEUR_SORTIES_PLAN_JOURS + 1)) {
    clore("plan-illisible", "plan-tronque", "plan-vide");
    if (jour(r.sortiesPlan?.jour, FRAICHEUR_SORTIES_PLAN_JOURS + 1)) clore("sorties-plan");
  }
  const s = r.sondeurRobots;
  if (s && frais(s.mesureLe, FRAICHEUR_SONDEUR_ROBOTS_JOURS)) {
    if (s.ttfbP75Ms !== null) clore("robots-ttfb");
    if (s.googlebot && !s.googlebot.partiel) {
      clore("robots-refus");
      if (s.googlebot.total >= PLANCHER_REQUETES_GOOGLEBOT) clore("robots-part-autre");
      prefixes.push("robots-txt-modifie:");
    }
  }
  if (r.refusRobotsIa && frais(r.refusRobotsIa.mesureLe, FRAICHEUR_REFUS_ROBOTS_IA_JOURS)) {
    for (const x of r.refusRobotsIa.robots) {
      if (x.requetes >= PLANCHER_REQUETES_REFUS) clore(`robot-ia-refuse-${x.robot}`);
    }
  }
  const d = r.deriveCloudflare;
  if (d && (d.etat === "ok" || d.etat === "ecart") && jour(d.leJour, 8)) {
    prefixes.push("cloudflare-derive:");
  }
  if (r.runs && r.runs.length > 0) clore("tache-arretee", "tache-en-echec");
  if (r.depense) clore("plafond-jour", "plafond-mois");
  if (r.motifs && !r.motifs.etatInitial && jour(r.motifs.jour, FRAICHEUR_MOTIFS_JOURS)) {
    prefixes.push("motifs-");
  }
  if (r.titres && r.titres.familles.length > 0) {
    if (frais(r.titres.calculeLe, FRAICHEUR_TITRES_JOURS)) prefixes.push("titres:");
  }
  const h = r.hote;
  if (h && jour(h.leJour, FRAICHEUR_HOTE_JOURS + 1)) {
    if (h.robots.etat !== "indisponible") clore("hote-robots", "hote-robot-bloque");
    if (h.dns.etat !== "indisponible") clore("hote-dns");
    if (h.connexion.etat !== "indisponible") clore("hote-accueil");
    if (h.connexion.etat === "ok") clore("hote-tls-lent");
    const red = [
      h.redirections.httpVersHttps,
      h.redirections.wwwVersApex,
      h.redirections.httpWwwVersApex,
    ];
    if (red.every((x) => x && x.etat !== "indisponible")) clore("hote-redirection");
    if (h.propriete.etat !== "indisponible") clore("hote-propriete");
    const dom = h.domaine;
    if (dom) {
      if (dom.expire) prefixes.push("domaine-expire-");
      if (dom.caa !== null && dom.caa !== "indetermine") clore("domaine-caa", "domaine-caa-absent");
      if (dom.ds !== null) clore("domaine-ds-absent");
      if (dom.ns !== null) clore("domaine-ns");
    }
  }
  // Une page illisible rend le contrôle du rendu partiel.
  if (
    r.rendu &&
    frais(r.rendu.releveLe, FRAICHEUR_RENDU_JOURS) &&
    r.rendu.rendu.statut !== "indisponible" &&
    r.rendu.rendu.defauts.every((x) => !x.motifs.includes("illisible"))
  ) {
    prefixes.push("rendu-robots:");
  }
  const a = r.apercus as Partial<InstantaneApercus> | null | undefined;
  if (a && frais(a.calculeLe, FRAICHEUR_APERCUS_JOURS) && Array.isArray(a.releves)) {
    for (const x of a.releves) {
      if (x?.mesuree === true) prefixes.push(`apercus:${x.gabarit}:`);
    }
  }

  return (cle) => exactes.has(cle) || prefixes.some((p) => cle.startsWith(p));
}
