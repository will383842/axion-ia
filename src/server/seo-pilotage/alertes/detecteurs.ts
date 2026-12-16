/**
 * Alertes e-mail immédiates du pilotage SEO — DÉTECTEURS PURS (aucun accès base, réseau ni
 * variable d'environnement). Ils reçoivent des chiffres déjà lus et rendent des alertes.
 *
 * Règle d'or : une donnée `null` (source indisponible, illisible, incomplète) ne produit JAMAIS
 * d'alerte. Un doute se tait ; ce n'est pas à une alerte de dire « je ne sais pas ».
 *
 * Aucune requête de recherche, aucune donnée personnelle : seulement des chemins de pages
 * publiques du site, des nombres et des phrases fixes.
 */
import { classerCouverture } from "../ecran/indexation";
import type { Totaux } from "../rapport";
import { ajouterJours } from "../ingestion/dates";
import type { ValeurApparences } from "../ingestion/apparences";
import { PLANCHER_REQUETES_REFUS, SEUIL_PART_REFUS, type RefusRobot } from "../geo/robots-ia";

/** Chute des affichages ou des clics Google (7 jours contre les 7 précédents), en proportion. */
export const SEUIL_CHUTE = 0.4;
/** Sous ces volumes sur la semaine précédente, une « chute » n'est que du bruit. */
export const PLANCHER_AFFICHAGES = 200;
export const PLANCHER_CLICS = 30;
/** Jours collectés requis (sur 7) pour comparer deux semaines. */
export const JOURS_MESURES_MIN = 6;
/** Tâche arrêtée ou en échec depuis ce nombre de jours. */
export const JOURS_TACHE_EN_PANNE = 2;
/** Dépense proche du plafond : à partir de cette part du sous-plafond du pilotage. */
export const SEUIL_PLAFOND = 0.8;
/** Une désindexation reste signalée tant que l'inspection a moins de ce nombre de jours. */
export const FENETRE_DESINDEXATION_JOURS = 7;

export interface Alerte {
  /** Clé stable (anti-répétition) : jamais de texte libre. */
  readonly cle: string;
  readonly titre: string;
  readonly quoi: string;
  readonly action: string;
}

const pct = (n: number): string => `${Math.round(n * 100)} %`;

export function alertesChute(courante: Totaux | null, precedente: Totaux | null): Alerte[] {
  if (!courante || !precedente) return [];
  if (courante.joursMesures < JOURS_MESURES_MIN || precedente.joursMesures < JOURS_MESURES_MIN) {
    return [];
  }
  const sortie: Alerte[] = [];
  const cas = [
    {
      cle: "chute-affichages",
      nom: "affichages",
      nomLong: "Les affichages du site dans Google",
      cour: courante.impressions,
      prec: precedente.impressions,
      plancher: PLANCHER_AFFICHAGES,
    },
    {
      cle: "chute-clics",
      nom: "clics",
      nomLong: "Les clics depuis Google",
      cour: courante.clics,
      prec: precedente.clics,
      plancher: PLANCHER_CLICS,
    },
  ] as const;
  for (const c of cas) {
    if (c.prec < c.plancher) continue;
    const baisse = (c.prec - c.cour) / c.prec;
    if (baisse < SEUIL_CHUTE) continue;
    sortie.push({
      cle: c.cle,
      titre: `Forte chute des ${c.nom} dans Google`,
      quoi: `${c.nomLong} ont baissé de ${pct(baisse)} sur les 7 derniers jours (${c.cour} contre ${c.prec} la semaine d'avant).`,
      action:
        "Ouvrir la console du pilotage, regarder quelles pages baissent, puis vérifier qu'aucune page importante n'est en panne ou désindexée (voir les autres alertes).",
    });
  }
  return sortie;
}

export interface RunCollecte {
  readonly jour: string;
  readonly statut: string;
  readonly debutLe: Date;
}

/** Collecte Search Console : deux derniers jours en échec, ou plus aucun passage depuis 2 jours. */
export function alertesCollecte(
  runs: ReadonlyArray<RunCollecte> | null,
  maintenant: Date,
): Alerte[] {
  if (!runs || runs.length === 0) return []; // jamais démarrée ou illisible : on ne sait pas
  const sortie: Alerte[] = [];
  const dernierPassage = Math.max(...runs.map((r) => r.debutLe.getTime()));
  const heures = JOURS_TACHE_EN_PANNE * 24;
  if (maintenant.getTime() - dernierPassage > heures * 3_600_000) {
    sortie.push({
      cle: "tache-arretee",
      titre: "La collecte du pilotage SEO est arrêtée",
      quoi: `Plus aucun passage de la collecte Google depuis plus de ${JOURS_TACHE_EN_PANNE} jours.`,
      action:
        "Vérifier que le worker tourne et que CONTENT_PILOTAGE_SEO est bien posée ; consulter les journaux du worker (« seo-pilotage-worker »).",
    });
  }
  const parJour = [...runs].sort((a, b) => (a.jour < b.jour ? 1 : -1));
  const deux = parJour.slice(0, JOURS_TACHE_EN_PANNE);
  if (deux.length === JOURS_TACHE_EN_PANNE && deux.every((r) => r.statut === "echec")) {
    sortie.push({
      cle: "tache-en-echec",
      titre: "La collecte du pilotage SEO échoue depuis 2 jours",
      quoi: `Les ${JOURS_TACHE_EN_PANNE} dernières collectes Google (${deux.map((r) => r.jour).join(", ")}) sont en échec.`,
      action:
        "Vérifier l'accès à Search Console (droits du compte de service) et les journaux du worker ; la collecte reprend toute seule une fois l'accès rétabli.",
    });
  }
  return sortie;
}

export interface Depense {
  readonly jourUsd: number;
  readonly moisUsd: number;
  readonly plafondJourUsd: number;
  readonly plafondMoisUsd: number;
}

/** Instantané `exploration_stats_gsc` (H12), déjà lu : seuls les nombres de la comparaison. */
export interface StatsExplorationLues {
  readonly importeLe: string;
  readonly baisse: number | null;
  readonly courante: number;
  readonly precedente: number;
}

/** Un import plus vieux que cela ne dit plus rien de l'état actuel : on se tait. */
export const FRAICHEUR_STATS_EXPLORATION_JOURS = 10;
/** H12 : baisse des demandes d'exploration de Google (7 j contre 7 j), en proportion. */
export const SEUIL_BAISSE_EXPLORATION_ALERTE = 0.3;

export function alertesExploration(s: StatsExplorationLues | null, maintenant: Date): Alerte[] {
  if (!s || s.baisse === null) return [];
  const t = Date.parse(s.importeLe);
  if (!Number.isFinite(t)) return [];
  if (maintenant.getTime() - t > FRAICHEUR_STATS_EXPLORATION_JOURS * 86_400_000) return [];
  if (s.baisse <= SEUIL_BAISSE_EXPLORATION_ALERTE) return [];
  return [
    {
      cle: "baisse-exploration",
      titre: "Google explore beaucoup moins le site",
      quoi: `Les demandes d'exploration de Google ont baissé de ${pct(s.baisse)} sur les 7 derniers jours de l'export (${s.courante} contre ${s.precedente} la semaine d'avant).`,
      action:
        "Dans la Search Console (Paramètres → Statistiques d'exploration), regarder l'état de l'hôte, les erreurs serveur et le temps de réponse ; vérifier que robots.txt n'a pas changé.",
    },
  ];
}

/** Instantané `exploration_sondeur_robots` (H8), déjà lu : des nombres et des dates seulement. */
export interface SondeurRobotsLu {
  readonly mesureLe: string;
  /** Googlebot vérifié : total et répartition (`null` : journal Caddy non lu). */
  readonly googlebot: {
    readonly total: number;
    readonly page: number;
    readonly refus: number;
    readonly erreurs5xx: number;
  } | null;
  readonly bingRefus: number;
  readonly bingErreurs5xx: number;
  readonly ttfbP75Ms: number | null;
  readonly robotsTxtModifieLe: string | null;
}

export const FRAICHEUR_SONDEUR_ROBOTS_JOURS = 3;
/** Sous ce nombre de requêtes vérifiées, une part n'est que du bruit. */
export const PLANCHER_REQUETES_GOOGLEBOT = 200;
/** Seul seuil : une alerte quand moins de la moitié des requêtes vérifiées visent des pages. */
export const SEUIL_PART_PAGES = 0.5;
/** Un refus ou une 5xx isolés ne sont pas une alerte : il en faut au moins ce nombre. */
export const PLANCHER_REFUS_OU_ERREURS = 3;
export const SEUIL_TTFB_P75_MS = 500;
/** Une modification de robots.txt reste signalée ce nombre de jours. */
export const FENETRE_ROBOTS_TXT_JOURS = 2;

export function alertesSondeurRobots(s: SondeurRobotsLu | null, maintenant: Date): Alerte[] {
  if (!s) return [];
  const t = Date.parse(s.mesureLe);
  if (!Number.isFinite(t)) return [];
  if (maintenant.getTime() - t > FRAICHEUR_SONDEUR_ROBOTS_JOURS * 86_400_000) return [];
  const sortie: Alerte[] = [];
  const g = s.googlebot;
  if (g && g.total >= PLANCHER_REQUETES_GOOGLEBOT) {
    const partPages = g.page / g.total;
    if (partPages < SEUIL_PART_PAGES) {
      sortie.push({
        cle: "robots-part-autre",
        titre: "Googlebot explore surtout autre chose que des pages",
        quoi: `Seulement ${pct(partPages)} des ${g.total} requêtes vérifiées de Googlebot visent des pages (le reste : préchargements, Markdown, fichiers).`,
        action:
          "Regarder la répartition par type dans la console (Exploration) ; vérifier les liens qui déclenchent des préchargements et robots.txt.",
      });
    }
  }
  const refus = (g?.refus ?? 0) + s.bingRefus;
  const erreurs = (g?.erreurs5xx ?? 0) + s.bingErreurs5xx;
  if (refus >= PLANCHER_REFUS_OU_ERREURS || erreurs >= PLANCHER_REFUS_OU_ERREURS) {
    sortie.push({
      cle: "robots-refus",
      titre: "Un moteur de recherche vérifié a reçu un refus ou une erreur",
      quoi: `Dans le journal du serveur : ${refus} refus (403/429) et ${erreurs} erreur(s) serveur (5xx) servis à Googlebot ou Bingbot vérifiés.`,
      action:
        "Vérifier Cloudflare (Security Events, Bot Fight Mode) et les erreurs 5xx du site : un moteur qui se fait refuser réduit son exploration.",
    });
  }
  if (s.ttfbP75Ms !== null && s.ttfbP75Ms > SEUIL_TTFB_P75_MS) {
    sortie.push({
      cle: "robots-ttfb",
      titre: "Le site répond lentement",
      quoi: `Délai de première réponse (p75) de ${s.ttfbP75Ms} ms sur l'échantillon de 30 pages (seuil ${SEUIL_TTFB_P75_MS} ms).`,
      action:
        "Regarder les pages sans cache (appel, connaissances) et la charge du serveur ; la lenteur freine l'exploration.",
    });
  }
  if (s.robotsTxtModifieLe) {
    const m = Date.parse(s.robotsTxtModifieLe);
    if (Number.isFinite(m) && maintenant.getTime() - m <= FENETRE_ROBOTS_TXT_JOURS * 86_400_000) {
      sortie.push({
        cle: "robots-txt-modifie",
        titre: "robots.txt a changé",
        quoi: "Le contenu de robots.txt servi par le site n'est plus celui du passage précédent.",
        action:
          "Vérifier que la modification est voulue (aucun moteur de recherche bloqué par erreur).",
      });
    }
  }
  return sortie;
}

export function alertesDepense(d: Depense | null): Alerte[] {
  if (!d) return [];
  const sortie: Alerte[] = [];
  const cas = [
    { cle: "plafond-jour", nom: "du jour", cum: d.jourUsd, plafond: d.plafondJourUsd },
    { cle: "plafond-mois", nom: "du mois", cum: d.moisUsd, plafond: d.plafondMoisUsd },
  ] as const;
  for (const c of cas) {
    if (!(c.plafond > 0) || !Number.isFinite(c.cum)) continue;
    if (c.cum < SEUIL_PLAFOND * c.plafond) continue;
    sortie.push({
      cle: c.cle,
      titre: `Dépense du pilotage proche du plafond ${c.nom}`,
      quoi: `${c.cum.toFixed(2)} $ dépensés sur un plafond ${c.nom} de ${c.plafond} $ (${pct(c.cum / c.plafond)}). Au plafond, les analyses de l'IA s'arrêtent.`,
      action:
        "Rien d'urgent si c'est voulu. Sinon, relever le plafond dans la configuration du contenu, ou laisser les analyses s'arrêter jusqu'à la prochaine période.",
    });
  }
  return sortie;
}

export interface PageEnPanne {
  readonly chemin: string;
  readonly code: string;
}

/** `null` = vérification impossible (réseau du worker) : aucune alerte. */
export function alertesPagesEnPanne(pages: ReadonlyArray<PageEnPanne> | null): Alerte[] {
  if (!pages || pages.length === 0) return [];
  return pages.map((p) => ({
    cle: `page-en-panne:${p.chemin}`,
    titre: `Page importante en panne : ${p.chemin}`,
    quoi: `La page ${p.chemin} ne répond pas correctement (${p.code}), deux essais de suite.`,
    action:
      "Ouvrir la page dans un navigateur ; si elle est bien en erreur, regarder le dernier déploiement et les journaux de l'application.",
  }));
}

export interface LigneInspection {
  readonly chemin: string;
  readonly inspecteLe: Date;
  readonly verdict: string | null;
  readonly couverture: string | null;
}

/**
 * Page importante désindexée : sa dernière inspection la dit non indexée alors que la précédente
 * la disait indexée. `lignes` est triée de la plus récente à la plus ancienne. Une page jamais
 * indexée, ou dont l'état n'est pas lisible (« autre »), ne produit rien.
 */
export function alertesDesindexation(
  lignes: ReadonlyArray<LigneInspection> | null,
  maintenant: Date,
): Alerte[] {
  if (!lignes) return [];
  const parChemin = new Map<string, LigneInspection[]>();
  for (const l of lignes) parChemin.set(l.chemin, [...(parChemin.get(l.chemin) ?? []), l]);
  const sortie: Alerte[] = [];
  for (const [chemin, ls] of parChemin) {
    const [derniere, avant] = ls;
    if (!derniere || !avant) continue;
    const age = maintenant.getTime() - derniere.inspecteLe.getTime();
    if (age > FENETRE_DESINDEXATION_JOURS * 86_400_000) continue;
    const apres = classerCouverture(derniere.verdict, derniere.couverture);
    if (apres === "indexe" || apres === "autre") continue;
    if (classerCouverture(avant.verdict, avant.couverture) !== "indexe") continue;
    sortie.push({
      cle: `desindexee:${chemin}`,
      titre: `Page importante désindexée : ${chemin}`,
      quoi: `Google ne garde plus la page ${chemin} dans son index (elle y était à l'inspection précédente).`,
      action:
        "Vérifier que la page n'est pas en « noindex » ni bloquée, puis demander une nouvelle indexation dans Search Console.",
    });
  }
  return sortie;
}

// ─── Apparences dans les résultats (P-gsc-3) ───────────────────────────────────

/** Jours complets les plus récents comparés, et jours de référence qui les précèdent. */
export const JOURS_APPARENCES_RECENTS = 3;
export const JOURS_APPARENCES_REFERENCE = 14;
/** Baisse relative (moyenne récente contre référence) à partir de laquelle on alerte. */
export const SEUIL_BAISSE_APPARENCE = 0.2;
/** Total d'affichages sur les 14 jours de référence, en dessous duquel une baisse n'est que du bruit. */
export const PLANCHER_APPARENCE_BAISSE = 50;
/** Même total, en dessous duquel même une disparition complète est ignorée. */
export const PLANCHER_APPARENCE_DISPARITION = 20;

const slug = (t: string): string =>
  t
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

/**
 * Chute d'un type de résultat enrichi (apparence) : moyenne des 3 derniers jours complets contre
 * les mêmes jours de semaine des 2 semaines précédentes (moyenne des décalages -7 et -14, pour
 * ne pas confondre un creux de week-end avec une chute), par type de recherche. Série = relevé 90 j final, complété et
 * corrigé par le relevé court (`all`, jours incomplets déjà écartés). Un jour sans ligne vaut 0.
 * Passage à 0 = grave ; référence sous le plancher ou donnée absente = silence.
 */
export function alertesApparences(valeur: ValeurApparences | null): Alerte[] {
  const court = valeur?.court;
  if (!valeur || !court) return [];
  const j3 = ajouterJours(court.fin, -3);

  const sortie: Alerte[] = [];
  for (const [type, c] of Object.entries(court.types)) {
    const l = valeur.types[type];
    if (c.etat !== "ok" || !c.parDate || !l || l.etat !== "ok" || !l.parDate) continue;
    // Fin des jours complets : avant le premier jour incomplet s'il est connu ; sinon dernier jour
    // portant au moins une ligne (toutes apparences), repli à J-3 si rien de récent (disparition totale).
    let dernier: string | null = null;
    for (const x of c.lignes) if (x.date && (!dernier || x.date > dernier)) dernier = x.date;
    const finComplet = court.premierJourIncomplet
      ? ajouterJours(court.premierJourIncomplet, -1)
      : dernier && dernier > j3 && dernier <= court.fin
        ? dernier
        : j3;
    const debutRecents = ajouterJours(finComplet, -(JOURS_APPARENCES_RECENTS - 1));
    const finRef = ajouterJours(debutRecents, -1);
    const debutRef = ajouterJours(finRef, -(JOURS_APPARENCES_REFERENCE - 1));
    if (debutRef < valeur.debut) continue;
    const series = new Map<string, Map<string, number>>();
    const poser = (ligne: { date: string | null; apparence: string; impressions: number }) => {
      if (!ligne.date) return;
      const m = series.get(ligne.apparence) ?? new Map<string, number>();
      m.set(ligne.date, ligne.impressions);
      series.set(ligne.apparence, m);
    };
    for (const x of l.lignes) if (x.date && x.date < court.debut) poser(x);
    for (const x of c.lignes) poser(x);
    for (const [apparence, jours] of series) {
      const somme = (de: string, a: string): number => {
        let t = 0;
        for (let j = de; j <= a; j = ajouterJours(j, 1)) t += jours.get(j) ?? 0;
        return t;
      };
      const cour = somme(debutRecents, finComplet) / JOURS_APPARENCES_RECENTS;
      // Référence : mêmes jours de semaine, décalages -7 et -14 (moyenne par jour).
      const ref =
        (somme(ajouterJours(debutRecents, -7), ajouterJours(finComplet, -7)) +
          somme(ajouterJours(debutRecents, -14), ajouterJours(finComplet, -14))) /
        (2 * JOURS_APPARENCES_RECENTS);
      // Les planchers restent exprimés en total équivalent sur 14 jours.
      const total = ref * JOURS_APPARENCES_REFERENCE;
      if (total < (cour === 0 ? PLANCHER_APPARENCE_DISPARITION : PLANCHER_APPARENCE_BAISSE))
        continue;
      const baisse = (ref - cour) / ref;
      if (baisse < SEUIL_BAISSE_APPARENCE) continue;
      const grave = cour === 0;
      const nom = `${apparence} (${type})`;
      sortie.push({
        cle: `apparence-${grave ? "grave-" : ""}${slug(type)}-${slug(apparence)}`,
        titre: grave
          ? `GRAVE : le résultat enrichi « ${nom} » a disparu de Google`
          : `Chute du résultat enrichi « ${nom} » dans Google`,
        quoi: grave
          ? `Plus aucun affichage de « ${nom} » sur les ${JOURS_APPARENCES_RECENTS} derniers jours complets (jusqu'au ${finComplet}), contre ${Math.round(ref)} par jour en moyenne avant.`
          : `Les affichages de « ${nom} » ont baissé de ${pct(baisse)} : ${Math.round(cour)} par jour sur les ${JOURS_APPARENCES_RECENTS} derniers jours complets (jusqu'au ${finComplet}), contre ${Math.round(ref)} par jour sur les mêmes jours de semaine des 2 semaines d'avant.`,
        action:
          "Vérifier les données structurées des pages concernées (test des résultats enrichis de Google), puis le rapport « Améliorations » de Search Console.",
      });
    }
  }
  return sortie;
}

/** Résumé du registre des URL sorties du plan (P-technique-2), déjà lu : des nombres et des dates seulement. */
export interface SortiesPlanLues {
  /** Dernier jour où un plan sain a été enregistré (`AAAA-MM-JJ`). */
  readonly jour: string;
  /** Nombre d'URL dont la sortie a été constatée CE jour-là. */
  readonly sortiesDuJour: number;
  readonly passage: { readonly jour: string; readonly issue: string } | null;
}

/** Au-delà de ce nombre d'URL sorties du plan en un jour, on prévient. */
export const SEUIL_SORTIES_PAR_JOUR = 20;
/** Un passage plus vieux que cela ne dit plus rien de l'état actuel : on se tait. */
export const FRAICHEUR_SORTIES_PLAN_JOURS = 2;

/** Procédure écrite dans l'alerte : le refus ne se lève jamais seul, c'est voulu. */
const ACTION_REAMORCAGE =
  "Ouvrir /sitemap-index.xml et le dernier déploiement. Si le plan est bien tombé par erreur, corriger le site : la référence n'a pas bougé et le prochain plan sain reprend seul. " +
  "Si la chute est voulue et constatée (retrait de pages décidé), réamorcer la référence : appeler reamorcerRegistreDisparues (src/server/seo-pilotage/inventaire/registre-disparues.ts), " +
  "qui remet dernierTotal à 0 dans la valeur seo_registre_urls_disparues de ContentGenConfig (la liste des sorties est gardée) ; le prochain passage de l'inventaire posera la nouvelle référence sans rien inscrire comme disparu.";

export function alertesSortiesPlan(s: SortiesPlanLues | null, maintenant: Date): Alerte[] {
  if (!s) return [];
  const frais = (jour: string | undefined): boolean => {
    const t = jour ? Date.parse(`${jour}T00:00:00Z`) : NaN;
    return (
      Number.isFinite(t) &&
      maintenant.getTime() - t <= (FRAICHEUR_SORTIES_PLAN_JOURS + 1) * 86_400_000
    );
  };
  const out: Alerte[] = [];
  if (s.passage?.issue === "plan_illisible" && frais(s.passage.jour)) {
    out.push({
      cle: "plan-illisible",
      titre: "Le plan du site est illisible",
      quoi: "Le registre des URL sorties du plan n'a pas pu lire le plan du site : rien n'a été conclu ce jour-là.",
      action:
        "Ouvrir /sitemap-index.xml et chaque sous-plan : un seul en erreur suffit. Regarder le dernier déploiement.",
    });
  }
  const frais_ = s.passage && frais(s.passage.jour);
  if (frais_ && s.passage?.issue === "plan_tronque") {
    out.push({
      cle: "plan-tronque",
      titre: "Le plan du site a perdu plus de 20 % de ses adresses",
      quoi: "Le registre des URL sorties du plan a refusé le plan du jour (chute de plus de 20 % par rapport à la référence) : rien n'a été conclu, et la référence n'a pas bougé.",
      action: ACTION_REAMORCAGE,
    });
  }
  if (frais_ && s.passage?.issue === "plan_vide") {
    out.push({
      cle: "plan-vide",
      titre: "Le plan du site est vide",
      quoi: "Le registre des URL sorties du plan a lu un plan sans aucune adresse : rien n'a été conclu ce jour-là.",
      action: ACTION_REAMORCAGE,
    });
  }
  if (frais(s.jour) && s.sortiesDuJour > SEUIL_SORTIES_PAR_JOUR) {
    out.push({
      cle: "sorties-plan",
      titre: "Beaucoup d'URL sont sorties du plan du site",
      quoi: `${s.sortiesDuJour} URL sont sorties du plan du site en une journée (seuil : ${SEUIL_SORTIES_PAR_JOUR}).`,
      action:
        "Ouvrir l'onglet Exploration du pilotage SEO, liste « Sorties du plan » : la cause présumée est indiquée pour chaque adresse.",
    });
  }
  return out;
}

/** Instantané `robots_ia_refus` (P-obs-7), déjà lu : robots de recherche, 24 h, des nombres seulement. */
export interface RefusRobotsIaLu {
  readonly mesureLe: string;
  readonly robots: readonly RefusRobot[];
}

export const FRAICHEUR_REFUS_ROBOTS_IA_JOURS = 3;

/** Un robot d'IA de recherche (≥ 20 requêtes sur 24 h) refusé à plus de 5 % : il ne pourra pas nous citer. */
export function alertesRobotsIaRefuses(s: RefusRobotsIaLu | null, maintenant: Date): Alerte[] {
  if (!s) return [];
  const t = Date.parse(s.mesureLe);
  if (!Number.isFinite(t)) return [];
  if (maintenant.getTime() - t > FRAICHEUR_REFUS_ROBOTS_IA_JOURS * 86_400_000) return [];
  return s.robots
    .filter((r) => r.requetes >= PLANCHER_REQUETES_REFUS && r.refus / r.requetes > SEUIL_PART_REFUS)
    .map((r) => ({
      cle: `robot-ia-refuse-${r.robot}`,
      titre: `Un robot d'IA de recherche est refusé (${r.robot})`,
      quoi: `${r.refus} refus (403/429) sur ${r.requetes} requêtes en 24 h, soit ${pct(r.refus / r.requetes)} (seuil ${pct(SEUIL_PART_REFUS)}).`,
      action:
        "Vérifier Cloudflare (Security Events, Bot Fight Mode, règles WAF) : un robot de recherche refusé ne peut pas citer le site dans ses réponses.",
    }));
}
