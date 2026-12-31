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
import type { EtatDomaine } from "../hote/domaine";
import type { RenduResultat } from "../sondes/rendu";
import type { InstantaneHote } from "../hote/tache";
import type { Totaux } from "../rapport";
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
  /** Absent = « alerte ». « info » : à lire, sans urgence. */
  readonly niveau?: "alerte" | "info";
  /** Durée d'anti-répétition propre (secondes) ; absent = durée par défaut de la tâche. */
  readonly repetitionS?: number;
  /** Grave : part aussi sur Telegram si `SEO_ALERTES_TELEGRAM_ENABLED` est allumé (P-mesure-5). */
  readonly grave?: boolean;
}

/** Plan « en attente » ou « pas relu » : un rappel par semaine n'apprend rien, 14 jours suffisent. */
export const REPETITION_SITEMAP_ATTENTE_S = 14 * 24 * 3600;
/** Plan avec erreurs ou avertissements : un rappel par semaine. */
export const REPETITION_SITEMAP_ERREURS_S = 7 * 24 * 3600;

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

/** Journal des motifs du jour (K5) : le MÊME relevé que l'alerte Telegram et la console, jamais un second calcul. */
export interface JournalMotifsLu {
  readonly jour: string;
  readonly etatInitial: boolean;
  readonly nouveaux: ReadonlyArray<string>;
  readonly entrees: number;
}
/** Au-delà de ce nombre de jours, le relevé est trop vieux pour alerter. */
export const FRAICHEUR_MOTIFS_JOURS = 2;

export function alertesMotifsJour(j: JournalMotifsLu | null, maintenant: Date): Alerte[] {
  if (!j || j.etatInitial) return [];
  const age = (maintenant.getTime() - Date.parse(`${j.jour}T00:00:00Z`)) / 86_400_000;
  if (!Number.isFinite(age) || age > FRAICHEUR_MOTIFS_JOURS) return [];
  const morceaux: string[] = [];
  if (j.nouveaux.length > 0) {
    morceaux.push(
      `${j.nouveaux.length} nouvelle(s) raison(s) de non-présence dans Google (${j.nouveaux.join(", ")})`,
    );
  }
  if (j.entrees > 0) morceaux.push(`${j.entrees} page(s) sortie(s) de Google`);
  if (morceaux.length === 0) return [];
  return [
    {
      cle: `motifs-${j.jour}`,
      titre: "Changement dans les raisons de non-présence dans Google",
      quoi: `${morceaux.join(" ; ")} depuis le relevé de la veille.`,
      action:
        "Ouvrir la console du pilotage, onglet Google, « Pages présentes dans Google » : le tableau des raisons montre ce qui a changé.",
    },
  ];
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

/** Un plan du site « en attente » depuis plus de ce nombre d'heures est bloqué. */
export const SITEMAP_ATTENTE_HEURES = 48;
/** Un plan du site que Google n'a pas relu depuis ce nombre de jours est à regarder. */
export const SITEMAP_LECTURE_JOURS = 14;

export interface SitemapLu {
  readonly chemin: string;
  readonly erreurs: number | null;
  readonly avertissements: number | null;
  readonly enAttente: boolean;
  readonly derniereLecture: string | null;
}

/**
 * Plans du site déclarés à Google. UNE alerte par plan, qui réunit ses problèmes. La clé ne porte
 * PAS le jour : un même problème garde la même clé, donc l'anti-répétition (7 ou 14 jours, `repetitionS`) l'espace ; un
 * problème d'une autre nature (erreurs, attente, pas relu) a sa propre clé.
 *
 * « En attente » est daté par la SOUMISSION, c'est-à-dire la première fois où le plan a été vu en
 * attente (`vuEnAttenteLe`, chemin → date ISO, tenu par la tâche) et non par la dernière lecture de
 * Google. Date absente ou illisible : le critère de durée se tait, jamais de fausse alerte.
 */
export function alertesSitemaps(
  sitemaps: ReadonlyArray<SitemapLu> | null,
  maintenant: Date,
  vuEnAttenteLe: Readonly<Record<string, string>> = {},
): Alerte[] {
  if (!sitemaps) return [];
  const sortie: Alerte[] = [];
  for (const s of sitemaps) {
    const t = s.derniereLecture ? Date.parse(s.derniereLecture) : NaN;
    const ageJ = Number.isFinite(t) ? (maintenant.getTime() - t) / 86_400_000 : null;
    const vu = vuEnAttenteLe[s.chemin] ? Date.parse(vuEnAttenteLe[s.chemin]!) : NaN;
    const attenteH = Number.isFinite(vu) ? (maintenant.getTime() - vu) / 3_600_000 : null;
    const graves: string[] = [];
    const natures: string[] = [];
    if (s.erreurs !== null && s.erreurs > 0) {
      graves.push(`${s.erreurs} erreur(s)`);
      natures.push("erreurs");
    }
    if (s.enAttente && attenteH !== null && attenteH > SITEMAP_ATTENTE_HEURES) {
      graves.push(`en attente depuis plus de ${SITEMAP_ATTENTE_HEURES} h`);
      natures.push("attente");
    }
    if (ageJ !== null && ageJ > SITEMAP_LECTURE_JOURS) {
      graves.push(`pas relu par Google depuis plus de ${SITEMAP_LECTURE_JOURS} jours`);
      natures.push("non-lu");
    }
    const infos: string[] = [];
    if (s.avertissements !== null && s.avertissements > 0) {
      infos.push(`${s.avertissements} avertissement(s)`);
    }
    if (graves.length === 0 && infos.length === 0) continue;
    const alerte = graves.length > 0;
    const chemin = s.chemin.replace(/[^A-Za-z0-9._~:/-]/g, "_").slice(0, 200);
    sortie.push({
      cle: `sitemap:${chemin}:${alerte ? natures.join("+") : "avertissements"}`,
      titre: alerte
        ? "Un plan du site pose problème à Google"
        : "Un plan du site a des avertissements",
      quoi: `${s.chemin.slice(0, 200)} : ${[...graves, ...infos].join(", ")}.`,
      action:
        "Ouvrir la Search Console (Plans du site), lire le détail du plan, corriger puis le renvoyer si besoin.",
      niveau: alerte ? "alerte" : "info",
      // Les erreurs n'héritent jamais des 14 jours : 7 jours dès qu'il y en a (ou seulement des avertissements).
      repetitionS:
        alerte && !natures.includes("erreurs")
          ? REPETITION_SITEMAP_ATTENTE_S
          : REPETITION_SITEMAP_ERREURS_S,
    });
  }
  return sortie;
}

/** Instantané `exploration_sondeur_robots` (H8), déjà lu : des nombres et des dates seulement. */
export interface SondeurRobotsLu {
  readonly mesureLe: string;
  /** Googlebot vérifié : total et répartition (`null` : non vérifié ou aucun passage). */
  readonly googlebot: {
    readonly total: number;
    readonly page: number;
    readonly refus: number;
    readonly erreurs5xx: number;
    /** Réponse Cloudflare tronquée : la part des pages n'est pas fiable. */
    readonly partiel?: boolean;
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
  if (g && !g.partiel && g.total >= PLANCHER_REQUETES_GOOGLEBOT) {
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
      quoi: `Dans les statistiques Cloudflare de la veille : ${refus} refus (403/429) et ${erreurs} erreur(s) serveur (5xx) servis à Googlebot ou Bingbot vérifiés.`,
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
        // La date de modification est dans la clé : « fausse/réglée » sur une modification ne tait pas la suivante.
        cle: `robots-txt-modifie:${s.robotsTxtModifieLe}`,
        titre: "robots.txt a changé",
        quoi: "Le contenu de robots.txt servi par le site n'est plus celui du passage précédent.",
        action:
          "Vérifier que la modification est voulue (aucun moteur de recherche bloqué par erreur).",
        grave: true,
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
  "Si la chute est voulue et constatée (retrait de pages décidé), réamorcer la référence : appeler reamorcerRegistreDisparues (script scripts/seo/reamorcer-registre-disparues.ts, avec --confirmer), " +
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
      action:
        "Un plan vide est une panne du site : ouvrir /sitemap-index.xml, chaque sous-plan et le dernier déploiement, puis corriger. La référence n'a pas bougé : le prochain plan sain reprend seul.",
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

/**
 * R10 : titres, descriptions, contenu. Instantané `seo:titres-descriptions` déjà lu (worker d'anomalies).
 * Une alerte par famille et par nature, clé stable (sans le jour), rappel hebdomadaire :
 * - « alerte » : titre ou description ABSENTS, titres ou descriptions EN DOUBLE (doublons du détecteur
 *   d'anomalies, source unique) ;
 * - « info » (console seulement, jamais de courriel) : longueurs, année périmée, bourrage, micro-gabarits.
 */
export interface FamilleTitresLue {
  readonly famille: string;
  readonly defauts: Readonly<
    Record<string, { readonly nombre: number; readonly exemples?: ReadonlyArray<string> }>
  >;
}
export interface TitresDescriptionsLus {
  readonly calculeLe: string;
  readonly familles: ReadonlyArray<FamilleTitresLue>;
  readonly gabarits: ReadonlyArray<{ readonly famille: string; readonly pages: number }>;
}

export const FRAICHEUR_TITRES_JOURS = 3;
export const REPETITION_TITRES_S = 7 * 24 * 3600;

const NATURES_ALERTE: ReadonlyArray<readonly [string, string]> = [
  ["titre_absent", "page(s) sans titre"],
  ["description_absente", "page(s) sans description"],
  ["titre_en_double", "page(s) au titre en double"],
  ["description_en_double", "page(s) à la description en double"],
];
const NATURES_INFO: ReadonlyArray<readonly [string, string]> = [
  ["titre_longueur", "titre(s) trop court(s) ou trop long(s)"],
  ["description_longueur", "description(s) trop courte(s) ou trop longue(s)"],
  ["annee_perimee", "titre(s) avec une année passée"],
  ["bourrage", "titre(s) ou H1 qui répètent le même mot"],
];

/** Quelques pages en exemple, des chemins publics relevés par l'instantané (3 au plus). */
function exemplesDe(
  f: FamilleTitresLue,
  natures: ReadonlyArray<readonly [string, string]>,
): string {
  const chemins = natures
    .flatMap(([d]) => f.defauts[d]?.exemples ?? [])
    .filter((c) => c.startsWith("/"))
    .map((c) => c.replace(/[^A-Za-z0-9._~%:/-]/g, "_").slice(0, 120));
  const uniques = [...new Set(chemins)].slice(0, 3);
  return uniques.length > 0 ? ` Par exemple : ${uniques.join(", ")}.` : "";
}

const nomSur = (s: string): string => s.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 60);

export function alertesTitresDescriptions(
  s: TitresDescriptionsLus | null,
  maintenant: Date,
): Alerte[] {
  if (!s) return [];
  const t = Date.parse(s.calculeLe);
  if (!Number.isFinite(t)) return [];
  if (maintenant.getTime() - t > FRAICHEUR_TITRES_JOURS * 86_400_000) return [];
  const sortie: Alerte[] = [];
  const gabaritsParFamille = new Map<string, { n: number; pages: number }>();
  for (const g of s.gabarits) {
    const c = gabaritsParFamille.get(g.famille) ?? { n: 0, pages: 0 };
    gabaritsParFamille.set(g.famille, { n: c.n + 1, pages: c.pages + g.pages });
  }
  for (const f of s.familles) {
    const famille = nomSur(f.famille);
    const nombre = (d: string): number => {
      const n = f.defauts[d]?.nombre;
      return typeof n === "number" && Number.isFinite(n) && n > 0 ? n : 0;
    };
    const graves = NATURES_ALERTE.filter(([d]) => nombre(d) > 0);
    if (graves.length > 0) {
      sortie.push({
        cle: `titres:${famille}:${graves.map(([d]) => d).join("+")}`,
        titre: `Titres ou descriptions à corriger (famille ${famille})`,
        quoi: `${graves.map(([d, l]) => `${nombre(d)} ${l}`).join(", ")}.${exemplesDe(f, graves)}`,
        action:
          "Partir des pages citées en exemple (les doublons sont aussi listés dans « Site explorer », « Anomalies »). Corriger le gabarit commun plutôt que page par page.",
        repetitionS: REPETITION_TITRES_S,
      });
    }
    const infos = NATURES_INFO.filter(([d]) => nombre(d) > 0).map(([d, l]) => `${nombre(d)} ${l}`);
    const g = gabaritsParFamille.get(f.famille);
    if (g) infos.push(`${g.n} gabarit(s) de titre qui ne changent que d'un mot (${g.pages} pages)`);
    if (infos.length > 0) {
      sortie.push({
        cle: `titres-info:${famille}`,
        titre: `Titres à améliorer (famille ${famille})`,
        quoi: `${infos.join(", ")}.`,
        action:
          "Rien d'urgent. Les gabarits à réécrire sont proposés dans l'onglet Équipe › À valider (corrections proposées).",
        niveau: "info",
        repetitionS: REPETITION_TITRES_S,
      });
    }
  }
  return sortie;
}

/** Un instantané de l'hôte plus vieux que cela ne dit plus rien : on se tait. */
export const FRAICHEUR_HOTE_JOURS = 2;
/** Poignée de main TLS au-delà : lente. */
export const SEUIL_TLS_MS = 1_500;

/** R6 : instantané `seo:hote`, déjà lu. « indisponible » ne produit jamais d'alerte. */
export function alertesHote(i: InstantaneHote | null, maintenant: Date): Alerte[] {
  if (!i) return [];
  const age = (maintenant.getTime() - Date.parse(`${i.leJour}T00:00:00Z`)) / 86_400_000;
  if (!Number.isFinite(age) || age > FRAICHEUR_HOTE_JOURS + 1) return [];
  const sortie: Alerte[] = [];
  const action = "Ouvrir le dernier déploiement et les réglages Cloudflare du domaine.";
  const ajouter = (cle: string, titre: string, quoi: string, grave = false): void => {
    sortie.push({ cle, titre, quoi, action, ...(grave ? { grave: true } : {}) });
  };
  if (i.robots.etat === "ecart") {
    const motifs = i.robots.motifs.filter((m) => m !== "robot_bloque");
    if (motifs.length > 0) {
      ajouter(
        "hote-robots",
        "robots.txt servi différent de l'attendu",
        `Le fichier servi présente : ${motifs.join(", ")}.`,
        motifs.includes("statut"),
      );
    }
    if (i.robots.robotsBloques.length > 0) {
      ajouter(
        "hote-robot-bloque",
        "Un robot important est bloqué par robots.txt",
        `Robot(s) bloqué(s) : ${i.robots.robotsBloques.join(", ")}.`,
        true,
      );
    }
  }
  if (i.dns.etat === "ecart") {
    ajouter("hote-dns", "Le domaine n'a plus d'adresse DNS", "Aucune adresse A ni AAAA.", true);
  }
  if (i.connexion.etat === "ecart") {
    ajouter(
      "hote-accueil",
      "La page d'accueil ne répond pas 200",
      `La page /fr répond ${i.connexion.statut}.`,
    );
  }
  const r = i.redirections;
  const redirections = [
    ["http vers https", r.httpVersHttps],
    ["www vers le domaine nu", r.wwwVersApex],
    ["http://www vers https", r.httpWwwVersApex],
  ] as const;
  const fautives = redirections.filter(([, e]) => e?.etat === "ecart").map(([nom]) => nom);
  if (fautives.length > 0) {
    ajouter(
      "hote-redirection",
      "Redirection d'hôte en plus d'un saut",
      `Redirection(s) à corriger : ${fautives.join(", ")} (attendu : un seul 301 ; http://www peut passer par https://www).`,
    );
  }
  if (i.propriete.etat === "ecart") {
    ajouter(
      "hote-propriete",
      "Le droit Search Console est perdu",
      "La propriété n'est plus lisible avec un droit suffisant.",
      true,
    );
  }
  if (i.connexion.etat === "ok" && i.connexion.tlsMs > SEUIL_TLS_MS) {
    ajouter(
      "hote-tls-lent",
      "Connexion TLS lente",
      `Poignée de main TLS de ${i.connexion.tlsMs} ms (seuil ${SEUIL_TLS_MS} ms).`,
    );
  }
  return sortie;
}

/** Seuils d'alerte avant l'expiration du nom de domaine, du plus proche au plus lointain. */
export const SEUILS_EXPIRATION_JOURS = [7, 30, 60] as const;
const REPETITION_DOMAINE_S = 7 * 24 * 3600;

/** R7 : expiration (J-60, J-30, J-7), serveurs de noms et CAA. */
export function alertesDomaine(d: EtatDomaine | null | undefined, maintenant: Date): Alerte[] {
  if (!d) return [];
  const sortie: Alerte[] = [];
  const t = d.expire ? Date.parse(`${d.expire}T00:00:00Z`) : NaN;
  if (Number.isFinite(t)) {
    const jours = Math.floor((t - maintenant.getTime()) / 86_400_000);
    const seuil = SEUILS_EXPIRATION_JOURS.find((s) => jours <= s);
    if (seuil !== undefined) {
      sortie.push({
        cle: `domaine-expire-${seuil}`,
        titre: "Le nom de domaine expire bientôt",
        quoi: `Expiration le ${d.expire} (dans ${jours} jour(s)).`,
        action:
          "Vérifier chez le bureau d'enregistrement que le renouvellement automatique est actif.",
        repetitionS: REPETITION_DOMAINE_S,
        ...(seuil <= 30 ? { grave: true } : {}),
      });
    }
  }
  if (d.caa === "exclut") {
    sortie.push({
      cle: "domaine-caa",
      titre: "L'enregistrement CAA exclut l'émetteur du certificat",
      quoi: "Le prochain renouvellement du certificat serait refusé.",
      action: "Corriger l'enregistrement CAA dans la zone DNS.",
      grave: true,
    });
  }
  if (d.caa === "absent") {
    sortie.push({
      cle: "domaine-caa-absent",
      titre: "Aucun enregistrement CAA",
      quoi: "N'importe quelle autorité peut émettre un certificat pour le domaine.",
      action: "Ajouter un enregistrement CAA dans la zone DNS.",
      niveau: "info",
    });
  }
  if (d.ds === false) {
    sortie.push({
      cle: "domaine-ds-absent",
      titre: "Aucun enregistrement DS (DNSSEC)",
      quoi: "Le registre ne déclare pas de délégation signée pour le domaine.",
      action: "Activer DNSSEC dans Cloudflare puis poser le DS chez le bureau d'enregistrement.",
      niveau: "info",
    });
  }
  if (d.ns === "autre") {
    sortie.push({
      cle: "domaine-ns",
      titre: "Les serveurs de noms ont changé",
      quoi: "Le domaine n'est plus servi par les serveurs de noms Cloudflare.",
      action: "Vérifier le compte du bureau d'enregistrement : changement voulu ou détournement.",
      grave: true,
    });
  }
  return sortie;
}

/** Constat de la sentinelle anti-piratage (R11), déjà lu dans le relevé des sondes. */
export interface ConstatSentinelleLu {
  readonly chemin: string;
  readonly code: string;
  readonly detail: string;
}

const LIBELLES_SENTINELLE: Readonly<Record<string, string>> = {
  lien_hors_liste: "lien sortant vers un domaine hors liste blanche",
  script_hors_liste: "script chargé depuis un domaine hors liste blanche",
  spam: "mot de spam dans la page",
  cloaking: "page différente pour Googlebot et pour un navigateur",
  retour_detourne: "bouton « Retour » détourné (historique empilé sans action de l'utilisateur)",
};

/** Un relevé de sondes plus vieux que cela ne dit plus rien de l'état actuel : on se tait. */
export const FRAICHEUR_SENTINELLE_JOURS = 2;

/**
 * Lit les constats de la sentinelle dans la valeur `seo_sondes` (déjà chargée). `null` si le
 * relevé est absent, non daté ou trop vieux : un relevé figé (sondes coupées, tâche en panne) ne
 * doit pas relancer chaque jour la même alerte GRAVE.
 */
export function constatsSentinelleFrais(
  valeur: unknown,
  maintenant: Date,
): ConstatSentinelleLu[] | null {
  const v = valeur as { releveLe?: unknown; sentinelle?: { constats?: unknown } } | null;
  if (!v || typeof v !== "object" || typeof v.releveLe !== "string") return null;
  const t = Date.parse(v.releveLe);
  if (!Number.isFinite(t)) return null;
  const age = maintenant.getTime() - t;
  if (age < 0 || age > FRAICHEUR_SENTINELLE_JOURS * 86_400_000) return null;
  const c = v.sentinelle?.constats;
  if (!Array.isArray(c)) return null;
  return c.filter(
    (x): x is ConstatSentinelleLu =>
      !!x &&
      typeof x.chemin === "string" &&
      typeof x.code === "string" &&
      typeof x.detail === "string",
  );
}

/**
 * Sentinelle anti-piratage (R11) : une alerte GRAVE par constat. Jamais de correction automatique :
 * l'action demandée est une vérification humaine. `null` ou liste vide : on se tait.
 */
export function alertesSentinelle(constats: ReadonlyArray<ConstatSentinelleLu> | null): Alerte[] {
  if (!constats || constats.length === 0) return [];
  const vus = new Set<string>();
  const sortie: Alerte[] = [];
  for (const c of constats) {
    const libelle = LIBELLES_SENTINELLE[c.code];
    if (!libelle) continue;
    const cle = `sentinelle:${c.code}:${c.chemin}:${c.detail}`;
    if (vus.has(cle)) continue;
    vus.add(cle);
    sortie.push({
      cle,
      titre: `GRAVE : signe de piratage possible sur ${c.chemin}`,
      quoi: `${c.chemin} : ${libelle} (${c.detail}).`,
      action:
        "Ouvrir la page, comparer au dernier déploiement et regarder les accès récents au serveur ; rien n'a été corrigé automatiquement.",
      grave: true,
    });
  }
  return sortie;
}

/** Espace privé lisible (R1), déjà lu dans le relevé des sondes. */
export interface ConstatPriveLu {
  /** Nom de la famille, ou « plans » pour une adresse privée présente dans un plan du site. */
  readonly famille: string;
  readonly detail: string;
}

/** Seuls les constats GRAVES d'un relevé frais (même règle de fraîcheur que la sentinelle). */
export function constatsPrivesFrais(valeur: unknown, maintenant: Date): ConstatPriveLu[] | null {
  const v = valeur as {
    releveLe?: unknown;
    prives?: {
      familles?: unknown;
      plans?: { prefixesPrivesDansLesPlans?: unknown };
    };
  } | null;
  if (!v || typeof v !== "object" || typeof v.releveLe !== "string") return null;
  const t = Date.parse(v.releveLe);
  if (!Number.isFinite(t)) return null;
  const age = maintenant.getTime() - t;
  if (age < 0 || age > FRAICHEUR_SENTINELLE_JOURS * 86_400_000) return null;
  const familles = Array.isArray(v.prives?.familles) ? v.prives.familles : [];
  const out: ConstatPriveLu[] = [];
  for (const f of familles) {
    if (f?.statut !== "grave" || typeof f.famille !== "string") continue;
    const motifs = Array.isArray(f.motifs) ? f.motifs.join(", ") : "";
    out.push({ famille: f.famille, detail: motifs });
  }
  const dansPlans = v.prives?.plans?.prefixesPrivesDansLesPlans;
  if (typeof dansPlans === "number" && dansPlans > 0) {
    out.push({ famille: "plans", detail: `${dansPlans} adresse(s) privée(s) au plan du site` });
  }
  return out;
}

/** R1 : une page privée lisible par Google est une alerte GRAVE. Aucune correction automatique. */
export function alertesPrives(constats: ReadonlyArray<ConstatPriveLu> | null): Alerte[] {
  return (constats ?? []).map((c) => ({
    cle: `prive:${c.famille}:${c.detail}`,
    titre: `GRAVE : page privée lisible par Google (${c.famille})`,
    quoi: `Espace privé « ${c.famille} » lisible par Google ou partagé en cache (${c.detail}).`,
    action:
      "Vérifier tout de suite la protection de cet espace (connexion, noindex, cache privé) ; rien n'a été corrigé automatiquement.",
    grave: true,
  }));
}

/** Le relevé des sondes est hebdomadaire : au-delà, on se tait. */
export const FRAICHEUR_RENDU_JOURS = 10;

/** R13 : `seo_sondes_dernier`, partie `rendu`, déjà lue. */
export function alertesRendu(
  s: { readonly releveLe: string; readonly rendu: RenduResultat } | null,
  maintenant: Date,
): Alerte[] {
  if (!s || s.rendu.statut !== "signale") return [];
  const t = Date.parse(s.releveLe);
  if (!Number.isFinite(t)) return [];
  if (maintenant.getTime() - t > FRAICHEUR_RENDU_JOURS * 86_400_000) return [];
  // Une page illisible une fois n'alerte pas ici : « pages en panne » s'en charge.
  const defauts = s.rendu.defauts
    .map((d) => ({ chemin: d.chemin, motifs: d.motifs.filter((m) => m !== "illisible") }))
    .filter((d) => d.motifs.length > 0);
  if (defauts.length === 0) return [];
  const motifs = [...new Set(defauts.flatMap((d) => d.motifs))].sort();
  return [
    {
      cle: `rendu-robots:${motifs.join("+")}`,
      titre: "Les robots ne voient pas la même chose que les visiteurs",
      quoi: `${defauts.length} page(s) de l'échantillon en défaut sans JavaScript (${motifs.join(", ")}), par exemple ${defauts
        .slice(0, 3)
        .map((d) => d.chemin)
        .join(", ")}.`,
      action:
        "Ouvrir la page sans JavaScript (mobile et ordinateur) et vérifier robots.txt pour les ressources.",
    },
  ];
}

/** R14 : instantané `seo:cloudflare-derive` déjà lu. Des NOMS de réglages seulement, jamais de valeur. */
export interface DeriveCloudflareLue {
  readonly leJour?: string;
  readonly etat?: string;
  readonly ecarts?: readonly string[];
}

export function alertesCloudflareDerive(s: DeriveCloudflareLue | null, maintenant: Date): Alerte[] {
  if (s?.etat !== "ecart" || !s.ecarts?.length) return [];
  const t = Date.parse(`${s.leJour ?? ""}T00:00:00Z`);
  if (!Number.isFinite(t) || maintenant.getTime() - t > 8 * 86_400_000) return [];
  const noms = s.ecarts.map((n) => n.replace(/[^a-z0-9_]/g, "_").slice(0, 40)).sort();
  return [
    {
      cle: `cloudflare-derive:${noms.join("+")}`,
      titre: "Un réglage Cloudflare a changé",
      quoi: `Réglage(s) différent(s) de la référence : ${noms.join(", ")}.`,
      action:
        "Ouvrir Cloudflare et comparer à la référence du dépôt privé. Si le changement est voulu, mettre la référence à jour (dépôt privé puis variable CLOUDFLARE_DERIVE_REFERENCE du worker).",
    },
  ];
}

/** R8 : seuls les écarts NOUVEAUX du relevé des redirections ; un écart qui dure n'alerte qu'une fois. */
export function alertesRedirections(valeur: unknown, maintenant: Date): Alerte[] {
  const v = valeur as {
    releveLe?: unknown;
    redirectionsDeclarees?: { nouveaux?: unknown };
  } | null;
  if (!v || typeof v !== "object" || typeof v.releveLe !== "string") return [];
  const t = Date.parse(v.releveLe);
  if (!Number.isFinite(t) || maintenant.getTime() - t > FRAICHEUR_RENDU_JOURS * 86_400_000) {
    return [];
  }
  const n = v.redirectionsDeclarees?.nouveaux;
  if (!Array.isArray(n)) return [];
  const ecarts = n.filter(
    (e): e is { source: string; motif: string } =>
      !!e && typeof e.source === "string" && typeof e.motif === "string",
  );
  if (ecarts.length === 0) return [];
  const cles = ecarts.map((e) => `${e.source}|${e.motif}`).sort();
  // Clé stable et courte (djb2) : même liste, même clé, tant que le relevé n'est pas refait.
  let h = 5381;
  for (const c of cles.join("\n")) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0;
  return [
    {
      cle: `redirections:${h.toString(36)}`,
      titre: "Des redirections du site ne répondent plus comme prévu",
      quoi: `${ecarts.length} nouvel(s) écart(s), par exemple ${ecarts
        .slice(0, 3)
        .map((e) => `${e.source} (${e.motif})`)
        .join(", ")}.`,
      action: "Ouvrir la console, onglet Exploration, « Redirections en écart ».",
      repetitionS: 14 * 24 * 3600,
    },
  ];
}
