/**
 * Worker BullMQ — le robot « pilotage SEO » (P4). File `seo-pilotage`, charge `{ tache, tick }`.
 *
 * ÉTEINT PAR DÉFAUT : sans `CONTENT_PILOTAGE_SEO="true"` exact, une tâche rend « saute » AVANT
 * toute lecture de base et tout appel réseau (aucun appel Google, aucune écriture).
 *
 * Fenêtre app/worker (AGENTS.md, « DEUX conteneurs ») : le worker peut tourner AVANT que la
 * migration de P2 soit passée. Une table ou colonne absente (P2021 / P2022) fait SAUTER la tâche,
 * sans échec : elle sera rejouée au créneau suivant.
 *
 * Une `tache` inconnue est journalisée et IGNORÉE — l'inverse du défaut de `content-refresh`
 * (AUDIT § 5 bis-4) : une app plus récente peut poser une tâche que ce worker ne connaît pas
 * encore, elle ne doit rien exécuter par défaut.
 *
 * Tâches : `ingestion-gsc` (06 h 37, Paris), `rattrapage-gsc` (jusqu'à 30 jours d'historique par passage),
 * `purge` (dimanche), `recalcul` (P6a, 07 h 07 : champs existants depuis l'historique, sans appel
 * Google), `inspection` (07 h, rotation d'inspection d'URL sous quota partagé), `robots-ia` (P10 :
 * passages des robots d'IA, agrégats Cloudflare ; sans jeton Cloudflare la tâche saute, « indisponible »),
 * `opportunites` (lot 1 SEO-GSC, lundi 10 h 07 : analyse P7 des agrégats, écriture idempotente dans
 * `seo_opportunites`), `propositions`, `mesure-effets` et `propositions-maj` (lot 22, lundi 10 h 47 : propositions de mise à jour d'articles à valider à l'écran ; éteinte par `MAJ_ARTICLES_OPPORTUNITES`) (branchés : `worker.ts` injecte leurs modules ;
 * ils ne sautent « non branché » que si l'injection manque), `citabilite` (lot 9, lundi 11 h 37 : note P12 par page, éteinte par `CITABILITE_ENABLED`), `bing-releve` (P17, lundi 08 h 37 : relevé Bing par page et par semaine ; éteint par `BING_RELEVE_ENABLED`,
 * saute avec « clé Bing absente du worker » si `BING_WMT_API_KEY` n'est pas transmise au worker).
 * `exploration` (lot 16, 07 h 37 : agrégats Cloudflare par robot et code HTTP, Caddy + DNS inverse en complément ;
 * éteinte par `EXPLORATION_MAISON_ENABLED`, « indisponible » sans jeton Cloudflare).
 * `alertes` (toutes les 6 h : e-mail groupé des problèmes sérieux ; éteinte par `CONTENT_PILOTAGE_ALERTES`).
 * Des NOMBRES seulement dans les journaux : jamais une requête de recherche,
 * jamais un nom.
 *
 * ⚠️ `inspection` est longue (jusqu'à 1 000 appels d'environ 7 s, cinq à la fois : 16 à 25 min) ; avec
 * `concurrency: 1`, les rattrapages de :07, :27 et :47 attendent derrière elle. Sans conséquence :
 * le rattrapage reprend au passage suivant. Une coupure brutale ne lui coûte un départ que si le passage
 * n'avançait pas (`oublierLesDeparts`).
 *
 * Marqueur de déploiement (`grep` dans le conteneur du worker) : `seo-pilotage-worker`.
 */
import { alerterQuotaGsc, avecTacheGsc } from "@/server/content-gen/seo/gsc-quota";
import { MAX_DEMARRAGES_CRON } from "@/server/queue/lib/max-demarrages-cron";
import { Worker, type Job } from "bullmq";

import { captureWorkerError } from "@/server/queue/lib/sentry-worker";
import type { SeoPilotageJobData } from "@/server/queue/types";
import { ArretTache, pauseQuiSarrete, relancerSiArret } from "@/server/seo-pilotage/arret";
import { noterDernierPassage } from "@/server/seo-pilotage/derniers-passages";
import type { AlerteEmailsGsc } from "@/server/seo-pilotage/emails-gsc";
import type { ArretRotation } from "@/server/seo-pilotage/inspection/rotation";
import {
  buildStub,
  estTableAbsente,
  lireModePilotage,
  pilotageSeoActif,
} from "@/server/seo-pilotage/interrupteur";

export const SEO_PILOTAGE_QUEUE_NAME = "seo-pilotage";

export const TACHES_SEO_PILOTAGE = [
  "ingestion-gsc",
  "rattrapage-gsc",
  "purge",
  "recalcul",
  "inspection",
  "robots-ia",
  "panel-geo",
  "bing-releve",
  // Lot 1 SEO-GSC : posées d'un coup, À LA FIN (un ancien worker les ignore : tâche inconnue).
  "opportunites",
  "propositions",
  "mesure-effets",
  // Lot 9 : score de citabilité hebdomadaire, À LA FIN (un ancien worker l'ignore).
  "citabilite",
  // Lot 23 : registre des méta des pages statiques, À LA FIN (un ancien worker l'ignore).
  "meta-statiques",
  // Lot 16 : statistiques d'exploration maison (un ancien worker l'ignore : tâche inconnue).
  "exploration",
  // Lot 26 : exploration par dossier et budget gaspillé (un ancien worker l'ignore), À LA FIN.
  "exploration-dossiers",
  // Lot 15 : sondes hors API (CrUX, Safe Browsing, HTTPS, vidéo, exploration). À la FIN.
  "sondes",
  // Lot 21 : liens branchés (graphe interne, Bing, CSV GSC). Éteint par `LIENS_PILOTAGE_ENABLED`.
  "liens",
  // Lot 24 : Search Analytics complet (types de recherche, apparences), À LA FIN, éteintes par défaut.
  "ingestion-gsc-types",
  "apparences-gsc",
  // Lot 25 : hôte, robots.txt, HTTPS, propriété, À LA FIN (un ancien worker l'ignore).
  "hote",
  // Lot 30 : contrôle des métadonnées des images (mesure seule), À LA FIN.
  "controle-images",
  // Lot 31 : sources du site (Plausible, Sentry, IndexNow), À LA FIN, éteinte par `SOURCES_SITE_ENABLED`.
  "sources-site",
  // Lot 22 : propositions de mise à jour d'articles, À LA FIN (un ancien worker l'ignore).
  "propositions-maj",
  // Lot 29 : tendances d'indexation (sitemaps, motifs d'exclusion), À LA FIN, éteinte par défaut.
  "tendances-indexation",
  // H12 : statistiques d'exploration Search Console (export CSV), À LA FIN, éteinte par défaut.
  "stats-exploration-gsc",
  // H8 : sondeur des robots (journal Caddy vérifié, TTFB, robots.txt), À LA FIN, éteint par défaut.
  "sondeur-robots",
  // Alertes e-mail immédiates (toutes les 6 h), À LA FIN (un ancien worker l'ignore). Éteinte par `CONTENT_PILOTAGE_ALERTES`.
  "alertes",
  // V2-1 : contrôle quotidien de cohérence du plan du site, À LA FIN (un ancien worker l'ignore : tâche
  // inconnue). Éteint par `SEO_COHERENCE_PLAN_ENABLED`. Aucune forme de job existante n'est modifiée.
  "coherence-plan",
  // V2-2 : battement de cœur par tâche (alerte Telegram « sans passage depuis 2 cadences »), À LA FIN
  // (un ancien worker l'ignore : tâche inconnue). Éteint par `SEO_BATTEMENT_ENABLED`.
  "battement",
  // V2-4 : inventaire des adresses connues de Google, À LA FIN (un ancien worker l'ignore : tâche
  // inconnue). Éteint par `SEO_INVENTAIRE_ENABLED`. Aucune forme de job existante n'est modifiée.
  "inventaire-urls",
  // V2-4 b : inspection hors liste (400 par jour, quota partagé), À LA FIN (un ancien worker l'ignore :
  // tâche inconnue). Éteinte par `SEO_INSPECTION_HORS_LISTE_ENABLED`.
  "inspection-hors-liste",
  // P-dc-1 : validateur JSON-LD servi, À LA FIN (un ancien worker l'ignore). Éteint par `JSONLD_VALIDATEUR_ENABLED`.
  "jsonld-validateur",
  // P-bing-5 : relevé Bing QUOTIDIEN (08 h 41), À LA FIN (un ancien worker l'ignore : tâche inconnue).
  // Éteint par `BING_RELEVE_ENABLED`.
  "bing-releve-jour",
  // P-gsc-5 : étalonnage de la part marque (classement officiel), À LA FIN (un ancien worker l'ignore).
  // Éteint par `GSC_MARQUE_OFFICIELLE_ENABLED`.
  "etalonnage-marque",
  // V2-3 (K5) : motifs d'exclusion par jour et alertes, À LA FIN (un ancien worker l'ignore : tâche
  // inconnue). Éteints par `SEO_MOTIFS_JOUR_ENABLED` ; l'alerte Telegram par `SEO_MOTIFS_ALERTE_ENABLED`.
  "motifs-jour",
  // V2-8 (K10) : propositions de correction par motif « À valider », À LA FIN (un ancien worker l'ignore :
  // tâche inconnue). Éteintes par `SEO_PROPOSITIONS_MOTIFS_ENABLED`. N'écrivent que des lignes `m`.
  "propositions-motifs",
  // P-gsc-4 : Search Console heure par heure, À LA FIN (un ancien worker l'ignore). Éteinte par `GSC_HORAIRE_ENABLED`.
  "gsc-horaire",
  // P-dc-7 : échantillon « Explorée, non indexée » par famille d'URL, À LA FIN (un ancien worker
  // l'ignore). Éteint par `INSPECTION_FAMILLES_ENABLED`.
  "echantillon-familles",
  // P-obs-6 : relevé horaire Cloudflare, À LA FIN (un ancien worker l'ignore : tâche inconnue).
  // Éteint par `EXPLORATION_HORAIRE_ENABLED`.
  "analytique-horaire",
  // N13 : série quotidienne des résultats enrichis par type, À LA FIN (un ancien worker l'ignore : tâche
  // inconnue). Éteinte par `SEO_ENRICHIS_SERIE_ENABLED`.
  "enrichis-serie",
  // P-sitemap-1 : mesure des plans du site contre les limites (60 % / 80 %), À LA FIN (un ancien worker
  // l'ignore). Éteinte par `SEO_PLANS_DU_SITE_ENABLED`.
  "plans-du-site",
  // P-ia-13 : sonde mensuelle des faits d'entité. Éteinte par `ENTITE_SONDE_ENABLED`.
  "entite",
  // R18 : autres moteurs et IA, hebdomadaire, À LA FIN (un ancien worker l'ignore).
  // Éteinte par `SOURCES_TRAFIC_ENABLED`.
  "sources-trafic",
  // Retraits quotidiens des offres expirées vers Google (URL_DELETED), À LA FIN (un ancien worker l'ignore :
  // tâche inconnue). Éteinte par `GOOGLE_INDEXING_API_ENABLED`.
  "offres-google",
  // G2-1 : veille des incidents Google (fil public, sans clé), À LA FIN (un ancien worker l'ignore :
  // tâche inconnue). Éteinte par `SEO_VEILLE_GOOGLE_ENABLED`.
  "veille-google",
  // G2-2 : veille documentaire mensuelle de Google, À LA FIN. Même interrupteur que G2-1.
  "veille-docs-google",
  // G6 : pages témoins comparées à chaque mise en ligne, À LA FIN (un ancien worker l'ignore).
  // Éteinte par `SEO_PAGES_TEMOINS_ENABLED`.
  "pages-temoins",
  // P-gsc-2 : relevé « IA générative » de la Search Console, À LA FIN (un ancien worker l'ignore : tâche
  // inconnue). Éteint par `SEO_GSC_IA_GENERATIVE_ENABLED`.
  "gsc-ia-generative",
  // P-mesure-10 : rapport mensuel d'une page, À LA FIN (un ancien worker l'ignore : tâche inconnue).
  // Éteint par `SEO_RAPPORT_MENSUEL_ENABLED`.
  "rapport-mensuel",
  // O12 : e-mails de la Search Console (actions manuelles, sécurité), À LA FIN (un ancien worker l'ignore :
  // tâche inconnue). Éteinte par `SEO_EMAILS_GSC_ENABLED`.
  "emails-gsc",
  // R19 : Microsoft Clarity, hebdomadaire, À LA FIN (un ancien worker l'ignore). Éteinte par
  // `CLARITY_LECTURE_ENABLED`.
  "clarity",
] as const;
export type TacheSeoPilotage = (typeof TACHES_SEO_PILOTAGE)[number];

export type IssueJob =
  | { readonly issue: "ignoree" }
  | { readonly issue: "saute"; readonly motif: string }
  | {
      readonly issue: "fait";
      readonly tache: TacheSeoPilotage;
      /** Passage coupé (arrêt du worker, erreurs de Google) : pages contrôlées avant. Absent = allé au bout. */
      readonly interrompuApres?: number;
    };

/**
 * Tâche du panel GEO (P11), INJECTÉE par `worker.ts` : l'appel à Claude et la porte de coût vivent
 * dans la zone du contenu automatisé ; ce fichier ne les importe pas. Absente : la tâche saute.
 */
export type TachePanelGeoInjectee = (deps: {
  readonly prisma: (typeof import("@/lib/prisma"))["prisma"];
}) => Promise<
  | { readonly issue: "saute"; readonly motif: string; readonly anormal: boolean }
  | {
      readonly issue: "fait";
      readonly posees: number;
      readonly dejaFaites: number;
      readonly arret: string | null;
    }
>;

/**
 * Lecture Bing par page (P17), INJECTÉE par `worker.ts` pour la même raison : le client Bing vit
 * dans la zone du contenu automatisé. Absente : la tâche saute.
 */
export type LirePagesBingInjectee = () => Promise<ReadonlyArray<{
  readonly page: string;
  readonly date: Date;
  readonly clics: number;
  readonly impressions: number;
  readonly position: number;
}> | null>;

/**
 * Tâche d'un lot suivant (propositions, mesure d'effets), INJECTÉE par `worker.ts` comme le panel
 * GEO. Absente : la tâche saute « non branché », sans erreur.
 */
export type TacheInjectee = (deps: {
  readonly prisma: (typeof import("@/lib/prisma"))["prisma"];
}) => Promise<{ readonly issue: "saute"; readonly motif: string } | { readonly issue: "fait" }>;

export interface TachesInjectees {
  readonly propositions?: TacheInjectee;
  readonly mesureEffets?: TacheInjectee;
  /** F158 : volumes de recherche, étape de `bing-releve` (éteinte par `BING_VOLUMES_ENABLED`). */
  readonly volumesMotsCles?: TacheInjectee;
  /** Lot 22 : source « opportunités » de la file maj-articles (propositions seulement). */
  readonly propositionsMaj?: TacheInjectee;
  /** P-bing-5 : lectures Bing du relevé quotidien (client du contenu automatisé). Absentes : la tâche saute. */
  readonly lecturesBingJour?: import("@/server/seo-pilotage/bing").LecturesBingJour;
  /** Maillage par lots tournants (R9) : plan, lecture de page, stockage d'état. Absent : « non branché ». */
  readonly liensRotation?: Pick<
    Parameters<(typeof import("@/server/seo-pilotage/liens/rotation"))["passageLiens"]>[0],
    "lirePlan" | "lirePage" | "stockage"
  >;
}

/** Alerte de la veille documentaire : « envoyée » seulement si Telegram l'a prise, et une seule fois. */
async function alerterVeilleDocs(a: {
  titre: string;
  detail: string;
  cle: string;
}): Promise<boolean> {
  const [{ notify }, { alerterUneFois }] = await Promise.all([
    import("@/server/notifications"),
    import("@/server/notifications/alerte-unique"),
  ]);
  return alerterUneFois("MONITORING_ALERT", a.cle, async () => {
    const r = await notify({
      category: "MONITORING_ALERT",
      payload: { kind: "seo_veille_docs_google", details: { titre: a.titre, detail: a.detail } },
      sync: true,
    });
    return Object.values(r.channels).includes("sent");
  });
}

/** O12 : une alerte par message. Grave = canal `SEO_ALERTE_GRAVE` ; sinon avis technique. Textes fixes seulement. */
async function alerterEmailsGsc(a: AlerteEmailsGsc): Promise<boolean> {
  const [{ notify }, { alerterUneFois }] = await Promise.all([
    import("@/server/notifications"),
    import("@/server/notifications/alerte-unique"),
  ]);
  const { cle, titre, quoi, action } = a;
  return alerterUneFois(a.grave ? "SEO_ALERTE_GRAVE" : "MONITORING_ALERT", cle, async () => {
    const r = await notify(
      a.grave
        ? { category: "SEO_ALERTE_GRAVE", payload: { cle, titre, quoi, action }, sync: true }
        : {
            category: "MONITORING_ALERT",
            payload: { kind: "seo_emails_gsc", details: { titre, detail: `${quoi} ${action}` } },
            sync: true,
          },
    );
    return Object.values(r.channels).includes("sent");
  });
}

function estTacheConnue(t: unknown): t is TacheSeoPilotage {
  return (TACHES_SEO_PILOTAGE as ReadonlyArray<unknown>).includes(t);
}

/** Alerte Telegram technique du quota Search Analytics. Jamais bloquante. */
async function alerterQuotaGscWorker(): Promise<void> {
  try {
    await alerterQuotaGsc({
      alerter: async (a) => {
        const { notify } = await import("@/server/notifications");
        await notify({
          category: "MONITORING_ALERT",
          payload: { kind: "seo_gsc_quota", details: { titre: a.titre, detail: a.detail } },
          dedupKey: a.cle,
        });
        return true;
      },
    });
  } catch {
    /* l'alerte ne fait jamais échouer une tâche */
  }
}

/** Tâche `battement` (V2-2) : alerte Telegram technique pour chaque tâche sans passage depuis 2 cadences. */
async function tacheBattementWorker(): Promise<IssueJob> {
  const { battementActif, tacheBattement } = await import("@/server/seo-pilotage/battement");
  if (!battementActif()) return { issue: "saute", motif: "battement_eteint" };
  if (buildStub()) return { issue: "saute", motif: "stub" };
  const [{ redis }, { notify }] = await Promise.all([
    import("@/lib/redis"),
    import("@/server/notifications"),
  ]);
  const b = await tacheBattement({
    redis: redis as unknown as Parameters<typeof tacheBattement>[0]["redis"],
    alerter: async (a) => {
      const r = await notify({
        category: "MONITORING_ALERT",
        payload: { kind: "seo_battement", details: { titre: a.titre, detail: a.detail } },
        dedupKey: a.cle,
      });
      return Object.values(r.channels).includes("sent");
    },
  });
  if (b.issue === "saute") return { issue: "saute", motif: b.motif };
  // Des nombres seulement.
  (b.enRetard > 0 ? console.warn : console.log)(
    `[seo-pilotage-worker] battement : ${b.enRetard} tâche(s) sans passage depuis 2 cadences, ${b.envoyees} alerte(s) envoyée(s)`,
  );
  return { issue: "fait", tache: "battement" };
}

/**
 * R22 : compteur hebdomadaire équipe/apporteurs (nombres seulement), sous SEO_EMPREINTES_ENABLED.
 * Lancé AVANT le contrôle des images : il ne dépend ni de `CONTROLE_IMAGES_ENABLED` ni de son échec,
 * et une panne ici ne fait pas échouer le reste.
 */
export async function lancerCompteurEquipe(
  prisma: Parameters<
    typeof import("@/server/seo-pilotage/empreintes").tacheCompteurEquipe
  >[0]["prisma"],
): Promise<void> {
  try {
    const { tacheCompteurEquipe } = await import("@/server/seo-pilotage/empreintes");
    const c = await tacheCompteurEquipe({
      prisma,
      // Lecture directe : une base illisible LÈVE ici (le plan, lui, n'affiche alors que le fondateur).
      lireFiches: async () => {
        const [{ listPublishedMembers }, { membresIndexablesEquipe }] = await Promise.all([
          import("@/lib/equipe/collaborateurs"),
          import("@/lib/equipe/hub"),
        ]);
        return membresIndexablesEquipe(await listPublishedMembers()).map((m) => ({
          slug: m.slug,
          category: m.category,
        }));
      },
    });
    if (c.issue === "saute") {
      console.log(`[seo-pilotage-worker] compteur-equipe sauté : ${c.motif}`);
    } else if (c.issue === "illisible") {
      console.error(
        `[seo-pilotage-worker] compteur-equipe NON LU : ${c.motif} (relevé précédent conservé)`,
      );
    } else {
      console.log(
        `[seo-pilotage-worker] compteur-equipe : ${c.compteur.equipe.pages} page(s) équipe, ${c.compteur.apporteurs.pages} page(s) apporteurs`,
      );
    }
  } catch (e) {
    console.error(
      `[seo-pilotage-worker] compteur-equipe en échec : ${e instanceof Error ? e.name : "erreur"}`,
    );
  }
}

/** Le temps que le nouveau worker prenne la file. */
const DELAI_REPRISE_MS = 60_000;

/**
 * Tâche arrêtée par une mise en ligne : la suite est posée pour le worker suivant (même forme de job),
 * et l'issue dit combien de pages sont gardées (0 = la tâche n'écrit qu'à la fin, elle repart du début).
 * Sans risque de boucle : une suite n'est posée qu'à l'arrêt d'un worker, et les quotas sont partagés.
 * Jamais bloquante : au pire, reprise au prochain passage planifié.
 */
async function interrompre(tache: TacheSeoPilotage, pages: number): Promise<IssueJob> {
  try {
    const { seoPilotageQueue } = await import("@/server/queue/queues");
    await seoPilotageQueue?.add(
      tache,
      { tache, tick: new Date().toISOString() },
      { delay: DELAI_REPRISE_MS, jobId: `${tache}-suite-${Date.now()}` },
    );
  } catch (e) {
    console.warn(
      `[seo-pilotage-worker] suite de ${tache} non posée : ${e instanceof Error ? e.name : "erreur"}`,
    );
  }
  return { issue: "fait", tache, interrompuApres: pages };
}

/**
 * Fin d'un contrôle Google. Quota du jour utilisé ou liste finie : passage normal. Worker arrêté : suite posée.
 * Google muet, qui refuse ou sans identifiants : passage dit « interrompu », jamais « fait », et SANS suite
 * (elle insisterait auprès d'un service en panne) ; le passage planifié suivant reprend.
 */
async function finControleGoogle(
  tache: TacheSeoPilotage,
  b: { readonly arret: ArretRotation; readonly inspectees: number },
): Promise<IssueJob> {
  if (b.arret === "arret_worker") return interrompre(tache, b.inspectees);
  if (b.arret === "fini" || b.arret === "quota_jour") return { issue: "fait", tache };
  return { issue: "fait", tache, interrompuApres: b.inspectees };
}

export async function runSeoPilotageJob(
  job: Pick<Job<SeoPilotageJobData>, "data">,
  panelGeo?: TachePanelGeoInjectee,
  lirePagesBing?: LirePagesBingInjectee,
  autres?: TachesInjectees,
  /** Vrai dès que ce worker s'arrête : les tâches longues s'arrêtent alors entre deux pages. */
  arretDemande?: () => boolean,
  /** Reprise de l'inspection : quel job tourne, et que faire quand il a prouvé qu'il avance. */
  reprise?: { readonly jobId?: string | undefined; readonly surProgres?: () => Promise<unknown> },
): Promise<IssueJob> {
  const tache: unknown = job.data?.tache;
  if (!estTacheConnue(tache)) {
    // Jamais de valeur brute dans le journal (longueur bornée, caractères non imprimables retirés).
    const vue = String(tache)
      .replace(/[^\w.-]/g, "?")
      .slice(0, 40);
    console.warn(`[seo-pilotage-worker] tâche inconnue ignorée : ${vue}`);
    return { issue: "ignoree" };
  }
  // Le battement ne dépend PAS de `CONTENT_PILOTAGE_SEO` : il surveille justement les passages,
  // et son propre interrupteur `SEO_BATTEMENT_ENABLED` est lu dans la tâche.
  if (tache === "battement") return tacheBattementWorker();
  if (!pilotageSeoActif()) return { issue: "saute", motif: "interrupteur_eteint" };
  if (buildStub()) {
    console.log("[seo-pilotage-worker] build stub : saut.");
    return { issue: "saute", motif: "stub" };
  }

  // Non branchées : saut AVANT toute lecture de base (le lot qui les branche injecte son module).
  if (
    (tache === "propositions" && !autres?.propositions) ||
    (tache === "mesure-effets" && !autres?.mesureEffets) ||
    (tache === "propositions-maj" && !autres?.propositionsMaj) ||
    (tache === "liens" && !autres?.liensRotation)
  ) {
    console.log(`[seo-pilotage-worker] ${tache} sauté : non branché.`);
    return { issue: "saute", motif: "non_branche" };
  }

  try {
    // Imports paresseux : Prisma n'est chargé qu'une fois l'interrupteur vérifié.
    const [{ prisma }, ingestion, recalcul, geo] = await Promise.all([
      import("@/lib/prisma"),
      import("@/server/seo-pilotage/ingestion"),
      import("@/server/seo-pilotage/recalcul"),
      import("@/server/seo-pilotage/geo"),
    ]);
    const mode = await lireModePilotage(prisma);
    // Tâches longues qui n'écrivent qu'à la fin : leurs pauses s'interrompent (`ArretTache`, plus bas).
    const attendre = pauseQuiSarrete(arretDemande);
    if (tache === "analytique-horaire") {
      const { tacheAnalytiqueHoraire } = await import("@/server/seo-pilotage/cloudflare/horaire");
      const r = await tacheAnalytiqueHoraire({ prisma });
      if (r.issue === "saute") {
        console.log(`[seo-pilotage-worker] ${tache} sauté : ${r.motif}`);
        return { issue: "saute", motif: r.motif };
      }
      // Des nombres et un motif fixe seulement.
      (r.raison ? console.warn : console.log)(
        `[seo-pilotage-worker] ${tache} (${mode}) : ${r.heuresLues} heure(s) lue(s), ${r.heuresEnEchec} en échec, ${r.incomplets} incomplète(s)${r.raison ? ` : ${r.raison}` : ""}`,
      );
      return { issue: "fait", tache };
    }
    if (tache === "recalcul") {
      const r = await recalcul.tacheRecalcul({ prisma });
      console.warn(
        r.issue === "saute"
          ? `[seo-pilotage-worker] recalcul (${mode}) sauté : ${r.motif}`
          : `[seo-pilotage-worker] recalcul (${mode}) : ${r.routesMisesAJour} route(s), ${r.motsCles} mot(s)-clé(s)`,
      );
      return r.issue === "saute" ? { issue: "saute", motif: r.motif } : { issue: "fait", tache };
    }
    if (tache === "inspection") {
      const [{ redis }, { tacheInspection }] = await Promise.all([
        import("@/lib/redis"),
        import("@/server/seo-pilotage/inspection/tache"),
      ]);
      const b = await tacheInspection({ prisma, redis, arretDemande, ...reprise });
      // Des nombres seulement : jamais un chemin, jamais une URL.
      const journal = b.arret === "fini" ? console.log : console.warn;
      journal(
        `[seo-pilotage-worker] inspection (${mode}) : ${b.inspectees} page(s) inspectée(s), ` +
          `${b.ecrites} ligne(s) écrite(s), ${b.inchangees} inchangée(s), ${b.echecs} échec(s), ${b.enrichisEchecs} archive(s) enrichie(s) en échec, arrêt ${b.arret}`,
      );
      // La suite, si elle va au bout, remplacera ce passage à l'écran ; sinon l'interruption se voit, avec
      // les pages de TOUT le passage.
      return finControleGoogle(tache, { arret: b.arret, inspectees: b.pagesDuPassage });
    }
    if (tache === "purge") {
      const b = await ingestion.tachePurge({ prisma });
      console.warn(
        `[seo-pilotage-worker] purge (${mode}) : ${b.semainesCumulees} semaine(s) cumulée(s), ` +
          `${b.semainesEnAttente} en attente, ${b.joursSupprimes} ligne(s) de jour supprimée(s), ` +
          `${b.semainesSupprimees} ligne(s) de semaine supprimée(s), ${b.requetesRetirees} requête(s) retirée(s)`,
      );
      // P-mesure-7 : cumul mensuel puis purge des mesures techniques, chacun sous son interrupteur.
      const { tacheConservation } = await import("@/server/seo-pilotage/series/conservation");
      const c = await tacheConservation({ prisma });
      if (c.issue === "fait") {
        (c.erreurs + c.anomalies > 0 ? console.warn : console.log)(
          `[seo-pilotage-worker] conservation (${c.mode}) : ${c.cumules} mois cumulé(s), ` +
            `${c.purgeables} ligne(s) purgeable(s), ${c.supprimees} supprimée(s), ` +
            `${c.anomalies} anomalie(s), ${c.erreurs} erreur(s)`,
        );
      }
      return { issue: "fait", tache };
    }
    if (tache === "robots-ia") {
      const b = await geo.tacheRobotsIa({ prisma });
      // Les motifs sont des phrases fixes, sans secret. Un saut anormal (jeton sans droit, erreur
      // Cloudflare) est un avertissement ; « pas de jeton » est l'état normal, en simple journal.
      if (b.issue === "saute") {
        (b.anormal ? console.warn : console.log)(
          `[seo-pilotage-worker] robots-ia sauté : ${b.motif}`,
        );
      } else {
        console.log(
          `[seo-pilotage-worker] robots-ia (${mode}) : ${b.lignes} ligne(s) d'agrégat, ${b.incomplets} jour(s) tronqué(s) laissé(s) tel(s)`,
        );
      }
      return b.issue === "saute" ? { issue: "saute", motif: b.motif } : { issue: "fait", tache };
    }
    if (tache === "bing-releve") {
      // Deux interrupteurs : `CONTENT_PILOTAGE_SEO` (déjà vérifié) et `BING_RELEVE_ENABLED`, lu dans
      // la tâche AVANT la clé. Clé absente du conteneur worker : saut, motif fixe, sans appel.
      if (!lirePagesBing) return { issue: "saute", motif: "lecture_bing_non_branchee" };
      const { tacheBingReleve, MOTIF_CLE_ABSENTE } = await import("@/server/seo-pilotage/bing");
      const b = await tacheBingReleve({ prisma, lirePages: lirePagesBing });
      // F158 : étape « volumes » après le relevé, sauf relevé éteint ou clé absente. Une erreur ici ne change pas
      // l'issue du relevé ; motif fixe au journal, jamais l'erreur brute (la clé est dans l'URL).
      // Deux interrupteurs : l'étape ne tourne pas si le relevé est éteint (ni si la clé manque).
      if (
        autres?.volumesMotsCles &&
        !(
          b.issue === "saute" &&
          (b.motif === MOTIF_CLE_ABSENTE || b.motif === "bing_releve_eteint")
        )
      ) {
        try {
          const v = await autres.volumesMotsCles({ prisma });
          if (v.issue === "saute") {
            console.log(`[seo-pilotage-worker] volumes-mots-cles sauté : ${v.motif}`);
          }
        } catch {
          console.error("[seo-pilotage-worker] volumes-mots-cles : échec de l'étape");
        }
      }
      // Des nombres et des motifs fixes seulement : jamais la clé, jamais une URL.
      if (b.issue === "saute") {
        console.log(`[seo-pilotage-worker] bing-releve sauté : ${b.motif}`);
        return { issue: "saute", motif: b.motif };
      }
      console.log(
        `[seo-pilotage-worker] bing-releve (${mode}) : ${b.pages} page(s), ${b.semaines} semaine(s)`,
      );
      return { issue: "fait", tache };
    }
    if (tache === "bing-releve-jour") {
      // Même interrupteur `BING_RELEVE_ENABLED`, lu dans la tâche AVANT la clé et tout appel.
      if (!autres?.lecturesBingJour) return { issue: "saute", motif: "lecture_bing_non_branchee" };
      const { tacheBingReleveJour } = await import("@/server/seo-pilotage/bing");
      const b = await tacheBingReleveJour({
        prisma: prisma as never,
        lire: autres.lecturesBingJour,
      });
      if (b.issue === "saute") {
        console.log(`[seo-pilotage-worker] bing-releve-jour sauté : ${b.motif}`);
        return { issue: "saute", motif: b.motif };
      }
      console.log(
        `[seo-pilotage-worker] bing-releve-jour (${mode}) : ${b.compteurs} compteur(s), ${b.echantillon} page(s) d'échantillon`,
      );
      return { issue: "fait", tache };
    }
    if (tache === "opportunites") {
      const { tacheOpportunites } = await import("@/server/seo-pilotage/opportunites/tache");
      const b = await tacheOpportunites({ prisma });
      if (b.issue === "saute") {
        console.log(`[seo-pilotage-worker] opportunites sauté : ${b.motif}`);
        return { issue: "saute", motif: b.motif };
      }
      // Des nombres seulement : jamais une requête ni une URL.
      console.log(
        `[seo-pilotage-worker] opportunites (${mode}) : semaine ${b.semaine}, ${b.propositions} proposition(s), ` +
          `${b.signalements} signalement(s), ${b.ecrites} ligne(s) écrite(s)`,
      );
      return { issue: "fait", tache };
    }
    if (tache === "citabilite") {
      const { tacheCitabilite } = await import("@/server/seo-pilotage/citabilite/tache");
      const b = await tacheCitabilite({ prisma, attendre });
      if (b.issue === "saute") {
        console.log(`[seo-pilotage-worker] citabilite sauté : ${b.motif}`);
        return { issue: "saute", motif: b.motif };
      }
      // Des nombres seulement : jamais un chemin ni une URL.
      console.log(
        `[seo-pilotage-worker] citabilite (${mode}) : ${b.pages} page(s), ${b.notees} notée(s), ${b.echecs} illisible(s)`,
      );
      return { issue: "fait", tache };
    }
    if (tache === "meta-statiques") {
      const { tacheMetaStatiques } = await import("@/server/seo-pilotage/mesure-meta/tache");
      const b = await tacheMetaStatiques({ prisma });
      // Des nombres seulement : jamais un chemin ni un texte de méta.
      console.log(
        `[seo-pilotage-worker] meta-statiques (${mode}) : ${b.creees} créée(s), ${b.dejaLa} déjà là, ${b.ignorees} ignorée(s)`,
      );
      // Registre des recettes (même tâche, même forme) : éteint par défaut, journal en nombres.
      const { tacheRegistreRecettes } =
        await import("@/server/seo-pilotage/registre-recettes/tache");
      await tacheRegistreRecettes({ prisma });
      return { issue: "fait", tache };
    }
    if (tache === "exploration") {
      const { tacheExploration } = await import("@/server/seo-pilotage/exploration");
      const b = await tacheExploration({ prisma });
      if (b.issue === "saute") {
        (b.anormal ? console.warn : console.log)(
          `[seo-pilotage-worker] exploration sautée : ${b.motif}`,
        );
        return { issue: "saute", motif: b.motif };
      }
      // Des nombres seulement : jamais une adresse, une URL ni un chemin.
      console.log(
        `[seo-pilotage-worker] exploration (${mode}) : ${b.lignes} ligne(s) d'agrégat, ${b.ecartes} imitateur(s) écarté(s)`,
      );
      return { issue: "fait", tache };
    }
    if (tache === "exploration-dossiers") {
      const { tacheExplorationDossiers } = await import("@/server/seo-pilotage/exploration");
      const b = await tacheExplorationDossiers({ prisma });
      if (b.issue === "saute") {
        (b.anormal ? console.warn : console.log)(
          `[seo-pilotage-worker] exploration-dossiers sautée : ${b.motif}`,
        );
        return { issue: "saute", motif: b.motif };
      }
      // Des nombres seulement : jamais une adresse, une URL ni un chemin.
      console.log(
        `[seo-pilotage-worker] exploration-dossiers (${mode}) : ${b.dossiers} dossier(s), ${b.propositions} proposition(s), ${b.ecartes} passage(s) écarté(s)`,
      );
      return { issue: "fait", tache };
    }
    if (tache === "sondes") {
      // Interrupteur propre `SEO_SONDES_ENABLED`, lu dans la tâche AVANT tout appel réseau.
      const { tacheSondes } = await import("@/server/seo-pilotage/sondes");
      const b = await tacheSondes({ prisma, attendre, pause: () => attendre(150) });
      if (b.issue === "saute") {
        console.log(`[seo-pilotage-worker] sondes sauté : ${b.motif}`);
        return { issue: "saute", motif: b.motif };
      }
      // Des statuts fixes seulement : jamais une URL, une clé ni un chemin.
      console.log(
        `[seo-pilotage-worker] sondes (${mode}) : ${Object.entries(b.statuts)
          .map(([k, v]) => `${k}=${v}`)
          .join(", ")}`,
      );
      return { issue: "fait", tache };
    }
    if (tache === "entite") {
      const { tacheEntite } = await import("@/server/seo-pilotage/entite");
      const b = await tacheEntite({ prisma });
      if (b.issue === "saute") {
        console.log(`[seo-pilotage-worker] entite sauté : ${b.motif}`);
        return { issue: "saute", motif: b.motif };
      }
      // Des nombres et des statuts fixes seulement.
      console.log(
        `[seo-pilotage-worker] entite (${mode}) : ${b.ecarts} écart(s), ${Object.entries(b.statuts)
          .map(([k, v]) => `${k}=${v}`)
          .join(", ")}`,
      );
      return { issue: "fait", tache };
    }
    if (tache === "liens") {
      const { passageLiens, passagesNecessaires } =
        await import("@/server/seo-pilotage/liens/rotation");
      const { PASSAGES_LIENS_PAR_JOUR } = await import("@/server/seo-pilotage/planification");
      const b = await passageLiens({ ...autres!.liensRotation!, arretDemande });
      if (b.issue === "saute") {
        console.log(`[seo-pilotage-worker] liens sauté : ${b.motif}`);
        return { issue: "saute", motif: b.motif };
      }
      // Des nombres et des statuts fixes seulement : jamais une URL ni un chemin.
      const r = b.resume;
      const necessaires = passagesNecessaires(b.couverture.plan);
      console.log(
        `[seo-pilotage-worker] liens (${mode}) : ${b.traitees} page(s) lue(s), ${b.illisibles} illisible(s)` +
          `${b.curseurAvance ? "" : " (lot retenté)"}${b.cycleBoucle ? ", cycle bouclé" : ""} ; ` +
          `${r.lues}/${b.couverture.plan} lue(s), ${r.orphelines ?? "indisponible"} orpheline(s), ` +
          `profondeur > 3 : ${r.profondeurSup3 ?? "indisponible"}, ${r.versRedirection} lien(s) vers 3xx, ` +
          `${r.versErreur} vers 4xx, ${r.horsNonSondees} cible(s) hors plan non sondée(s)` +
          `${r.partiel ? ", résultat partiel" : ""}`,
      );
      if (b.interrompu) return interrompre(tache, b.traitees);
      if (necessaires > PASSAGES_LIENS_PAR_JOUR * 14) {
        console.warn(
          `[seo-pilotage-worker] liens : ${necessaires} passage(s) pour couvrir le plan, la cadence en offre ${PASSAGES_LIENS_PAR_JOUR * 14} en 14 jours`,
        );
      }
      if (b.alerte) {
        console.warn(
          `[seo-pilotage-worker] liens : couverture à 14 jours ${b.alerte.pourcent} % (${b.alerte.couvertes}/${b.alerte.plan})`,
        );
        try {
          const { notify } = await import("@/server/notifications");
          await notify({
            category: "MONITORING_ALERT",
            payload: {
              kind: "seo_liens_couverture",
              details: {
                titre: "Maillage : couverture à 14 jours sous 80 %",
                detail: `${b.alerte.couvertes} pages sur ${b.alerte.plan} lues en 14 jours (${b.alerte.pourcent} %).`,
              },
            },
            dedupKey: "seo_liens_couverture",
          });
        } catch {
          console.warn("[seo-pilotage-worker] liens : alerte de couverture non envoyée");
        }
      }
      return { issue: "fait", tache };
    }
    if (tache === "ingestion-gsc-types") {
      const b = await ingestion.tacheIngestionTypes({ prisma });
      if (b.issue === "saute") {
        console.log(`[seo-pilotage-worker] ingestion-gsc-types sauté : ${b.motif}`);
        return { issue: "saute", motif: b.motif };
      }
      // Des noms de type et des états seulement : jamais une page ni une requête.
      console.log(
        `[seo-pilotage-worker] ingestion-gsc-types (${mode}) : ${b.types.map((t) => `${t.type}=${t.etat}`).join(", ")}`,
      );
      return { issue: "fait", tache };
    }
    if (tache === "gsc-horaire") {
      const b = await ingestion.tacheHoraire({ prisma });
      if (b.issue === "saute") {
        console.log(`[seo-pilotage-worker] gsc-horaire sauté : ${b.motif}`);
        return { issue: "saute", motif: b.motif };
      }
      console.log(
        `[seo-pilotage-worker] gsc-horaire (${mode}) : ${b.points} heure(s), ${b.partiels} partielle(s)`,
      );
      return { issue: "fait", tache };
    }
    if (tache === "gsc-ia-generative") {
      const { tacheIaGenerativeApi } =
        await import("@/server/seo-pilotage/ingestion/ia-generative-api");
      const b = await tacheIaGenerativeApi({ prisma });
      if (b.issue === "saute") {
        console.log(`[seo-pilotage-worker] gsc-ia-generative sauté : ${b.motif}`);
        return { issue: "saute", motif: b.motif };
      }
      console.log(
        `[seo-pilotage-worker] gsc-ia-generative (${mode}) : ${b.sections} coupe(s) lue(s), ${b.indisponibles} indisponible(s)`,
      );
      return { issue: "fait", tache };
    }
    if (tache === "apparences-gsc") {
      const b = await ingestion.tacheApparences({ prisma });
      if (b.issue === "saute") {
        console.log(`[seo-pilotage-worker] apparences-gsc sauté : ${b.motif}`);
        return { issue: "saute", motif: b.motif };
      }
      console.log(
        `[seo-pilotage-worker] apparences-gsc (${mode}) : ${b.ok} type(s) lu(s), ${b.indisponibles} indisponible(s)${b.tronques > 0 ? `, ${b.tronques} tronqué(s) (jours récents gardés)` : ""}`,
      );
      return { issue: "fait", tache };
    }
    if (tache === "hote") {
      // R14 : greffé sur la tâche quotidienne de l'hôte, avec son propre interrupteur.
      try {
        const { tacheCloudflareDerive } =
          await import("@/server/seo-pilotage/cloudflare-derive/tache");
        const d = await tacheCloudflareDerive({ prisma });
        if (d.issue === "fait") console.log(`[seo-pilotage-worker] cloudflare-derive : ${d.etat}`);
      } catch {
        console.warn("[seo-pilotage-worker] cloudflare-derive : relevé impossible");
      }
      const { tacheHote } = await import("@/server/seo-pilotage/hote/tache");
      const b = await tacheHote({ prisma });
      if (b.issue === "saute") return { issue: "saute", motif: b.motif };
      // Un état fixe seulement : jamais une URL, un chemin ni un contenu de robots.txt.
      (b.etat === "ok" ? console.log : console.warn)(
        `[seo-pilotage-worker] hote (${mode}) : ${b.etat}`,
      );
      return { issue: "fait", tache };
    }
    if (tache === "tendances-indexation") {
      const { tacheTendancesIndexation } =
        await import("@/server/seo-pilotage/ecran/tendances-indexation");
      const { gscListerSitemaps } = await import("@/server/content-gen/seo/gsc-client");
      const b = await tacheTendancesIndexation({ prisma, lister: () => gscListerSitemaps() });
      if (b.issue === "saute") return { issue: "saute", motif: b.motif };
      console.log(`[seo-pilotage-worker] tendances-indexation (${mode}) : ${b.alertes} alerte(s)`);
      return { issue: "fait", tache };
    }
    if (tache === "stats-exploration-gsc") {
      const { tacheStatsExplorationGsc } = await import("@/server/seo-pilotage/exploration");
      const b = await tacheStatsExplorationGsc({ prisma });
      if (b.issue === "saute") {
        console.log(`[seo-pilotage-worker] stats-exploration-gsc sautée : ${b.motif}`);
        return { issue: "saute", motif: b.motif };
      }
      // Des nombres seulement.
      console.log(
        `[seo-pilotage-worker] stats-exploration-gsc (${mode}) : ${b.jours} jour(s), baisse ${b.baisse === null ? "non comparable" : `${Math.round(b.baisse * 100)} %`}`,
      );
      return { issue: "fait", tache };
    }
    if (tache === "sondeur-robots") {
      const { tacheSondeurRobots } = await import("@/server/seo-pilotage/exploration");
      const b = await tacheSondeurRobots({ prisma });
      if (b.issue === "saute") {
        console.log(`[seo-pilotage-worker] sondeur-robots sauté : ${b.motif}`);
        return { issue: "saute", motif: b.motif };
      }
      // Des nombres seulement : jamais d'adresse IP ni de chemin.
      console.log(
        `[seo-pilotage-worker] sondeur-robots (${mode}) : ${b.robots === null ? "robots non vérifiables" : `${b.robots} robot(s)`}, ${b.ttfbMesures} mesure(s) TTFB`,
      );
      return { issue: "fait", tache };
    }
    if (tache === "sources-site") {
      const { tacheSourcesSite } = await import("@/server/seo-pilotage/sources-site");
      const b = await tacheSourcesSite({ prisma });
      if (b.issue === "saute") {
        console.log(`[seo-pilotage-worker] sources-site sauté : ${b.motif}`);
        return { issue: "saute", motif: b.motif };
      }
      // Des états et des nombres seulement : jamais une clé, une URL ni une requête.
      console.log(
        `[seo-pilotage-worker] sources-site (${mode}) : plausible ${b.plausible}, sentry ${b.sentry}, ` +
          `${b.alertes} alerte(s), indexnow ${b.indexnow.issue === "fait" ? `${b.indexnow.envoyees} envoyée(s)` : b.indexnow.motif}`,
      );
      return { issue: "fait", tache };
    }
    if (tache === "alertes") {
      // Interrupteur propre `CONTENT_PILOTAGE_ALERTES`, lu dans la tâche AVANT toute lecture.
      const { tacheAlertes, alertesActives } = await import("@/server/seo-pilotage/alertes");
      if (!alertesActives()) return { issue: "saute", motif: "alertes_eteintes" };
      const [{ redis }, { sendEmail }] = await Promise.all([
        import("@/lib/redis"),
        import("@/lib/email/client"),
      ]);
      const b = await tacheAlertes({
        prisma,
        redis: redis as unknown as Parameters<typeof tacheAlertes>[0]["redis"],
        envoyer: sendEmail,
      });
      if (b.issue === "saute") {
        console.log(`[seo-pilotage-worker] alertes sauté : ${b.motif}`);
        return { issue: "saute", motif: b.motif };
      }
      // Des nombres seulement : jamais le contenu d'une alerte.
      console.log(
        `[seo-pilotage-worker] alertes (${mode}) : ${b.detectees} détectée(s), ${b.envoyees} envoyée(s)`,
      );
      return { issue: "fait", tache };
    }
    if (tache === "rapport-mensuel") {
      // Interrupteur propre `SEO_RAPPORT_MENSUEL_ENABLED`, lu dans la tâche AVANT toute lecture.
      const { tacheRapportMensuel, rapportMensuelActif } =
        await import("@/server/seo-pilotage/rapport-mensuel");
      if (!rapportMensuelActif()) return { issue: "saute", motif: "rapport_mensuel_eteint" };
      const { sendEmail } = await import("@/lib/email/client");
      const b = await tacheRapportMensuel({ prisma, envoyer: sendEmail });
      if (b.issue === "saute") {
        console.log(`[seo-pilotage-worker] rapport-mensuel sauté : ${b.motif}`);
        return { issue: "saute", motif: b.motif };
      }
      console.log(`[seo-pilotage-worker] rapport-mensuel (${mode}) : envoyé`);
      return { issue: "fait", tache };
    }
    if (tache === "coherence-plan") {
      // Interrupteur propre `SEO_COHERENCE_PLAN_ENABLED`, lu dans la tâche AVANT tout appel réseau.
      const { coherencePlanActif, tacheCoherencePlan } =
        await import("@/server/seo-pilotage/coherence-plan");
      if (!coherencePlanActif()) return { issue: "saute", motif: "eteint" };
      const { notify } = await import("@/server/notifications");
      const b = await tacheCoherencePlan({
        prisma,
        arretDemande,
        alerter: async (a) => {
          const r = await notify({
            category: "MONITORING_ALERT",
            payload: { kind: "seo_coherence_plan", details: { titre: a.titre, detail: a.detail } },
            dedupKey: a.cle,
          });
          return Object.values(r.channels).includes("sent");
        },
      });
      if (b.issue === "saute") {
        console.log(`[seo-pilotage-worker] coherence-plan sauté : ${b.motif}`);
        return { issue: "saute", motif: b.motif };
      }
      // Des nombres seulement : jamais une URL.
      console.log(
        `[seo-pilotage-worker] coherence-plan (${mode}) : ${b.controlees} URL contrôlée(s), ${b.termine ? "terminé" : "à reprendre"}, ${b.nouveaux} nouvelle(s) incohérence(s)`,
      );
      if (b.interrompu) return interrompre(tache, b.controlees);
      return { issue: "fait", tache };
    }
    if (tache === "pages-temoins") {
      // Interrupteur propre `SEO_PAGES_TEMOINS_ENABLED`, lu AVANT toute requête.
      const { pagesTemoinsActives, tachePagesTemoins } =
        await import("@/server/seo-pilotage/pages-temoins");
      if (!pagesTemoinsActives()) return { issue: "saute", motif: "eteint" };
      const { notify } = await import("@/server/notifications");
      const b = await tachePagesTemoins({
        prisma,
        alerter: async (a) => {
          const r = await notify({
            category: "MONITORING_ALERT",
            payload: { kind: "seo_pages_temoins", details: { titre: a.titre, detail: a.detail } },
            dedupKey: a.cle,
          });
          return Object.values(r.channels).includes("sent");
        },
      });
      if (b.issue === "saute") {
        // « meme_version » est le cas normal de presque chaque passage : pas de journal.
        if (b.motif !== "meme_version") {
          console.log(`[seo-pilotage-worker] pages-temoins sauté : ${b.motif}`);
        }
        return { issue: "saute", motif: b.motif };
      }
      // Des nombres seulement : jamais une adresse.
      console.log(
        `[seo-pilotage-worker] pages-temoins (${mode}) : ${b.lues} page(s) lue(s), ${b.regressions} régression(s)${b.amorcage ? ", premier relevé" : ""}`,
      );
      return { issue: "fait", tache };
    }
    if (tache === "jsonld-validateur") {
      // Interrupteur propre `JSONLD_VALIDATEUR_ENABLED`, lu dans la tâche AVANT toute requête.
      const { jsonldValidateurActif, tacheJsonldValidateur } =
        await import("@/server/seo-pilotage/donnees-structurees");
      if (!jsonldValidateurActif()) return { issue: "saute", motif: "eteint" };
      const b = await tacheJsonldValidateur({ prisma, pause: attendre });
      if (b.issue === "saute") {
        console.log(`[seo-pilotage-worker] jsonld-validateur sauté : ${b.motif}`);
        return { issue: "saute", motif: b.motif };
      }
      console.log(
        `[seo-pilotage-worker] jsonld-validateur (${mode}) : ${b.gabarits} gabarit(s), ${b.erreurs} en erreur, ${b.pagesNonLues} non lue(s)`,
      );
      return { issue: "fait", tache };
    }
    if (tache === "inventaire-urls") {
      // Interrupteur propre `SEO_INVENTAIRE_ENABLED`, lu dans la tâche AVANT toute lecture.
      const { inventaireActif, tacheInventaireUrls } =
        await import("@/server/seo-pilotage/inventaire");
      if (!inventaireActif()) return { issue: "saute", motif: "eteint" };
      const b = await tacheInventaireUrls({ prisma });
      if (b.issue === "saute") {
        console.log(`[seo-pilotage-worker] inventaire-urls sauté : ${b.motif}`);
        return { issue: "saute", motif: b.motif };
      }
      // Des nombres seulement : jamais une adresse.
      console.log(
        `[seo-pilotage-worker] inventaire-urls (${mode}) : ${b.total} adresse(s), ${b.creees} nouvelle(s), ${b.reclassees} reclassée(s)`,
      );
      return { issue: "fait", tache };
    }
    if (tache === "inspection-hors-liste") {
      // Interrupteur propre `SEO_INSPECTION_HORS_LISTE_ENABLED`, lu dans la tâche AVANT toute lecture.
      const [
        { redis },
        { inspectionHorsListeActive, memoireEchecsRedis, tacheInspectionHorsListe },
        tacheInsp,
        quota,
      ] = await Promise.all([
        import("@/lib/redis"),
        import("@/server/seo-pilotage/inspection/hors-liste"),
        import("@/server/seo-pilotage/inspection/tache"),
        import("@/server/seo-pilotage/inspection/quota"),
      ]);
      if (!inspectionHorsListeActive()) return { issue: "saute", motif: "eteint" };
      const b = await tacheInspectionHorsListe({
        prisma,
        magasinQuota: quota.magasinQuotaRedis(redis),
        echecs: memoireEchecsRedis(redis),
        inspecter: tacheInsp.inspecterAvecEtat,
        attendre: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
        arretDemande,
      });
      if (b.issue === "saute") {
        console.log(`[seo-pilotage-worker] inspection-hors-liste sautée : ${b.motif}`);
        return { issue: "saute", motif: b.motif };
      }
      // Des nombres seulement : jamais une adresse.
      console.log(
        `[seo-pilotage-worker] inspection-hors-liste (${mode}) : ${b.inspectees} adresse(s) inspectée(s), ` +
          `${b.ecrites} ligne(s) écrite(s), ${b.inchangees} inchangée(s), ${b.echecs} échec(s), ${b.enrichisEchecs} archive(s) enrichie(s) en échec, arrêt ${b.arret}`,
      );
      return finControleGoogle(tache, b);
    }
    if (tache === "echantillon-familles") {
      // Interrupteur propre `INSPECTION_FAMILLES_ENABLED`, lu dans la tâche AVANT toute lecture.
      const [{ redis }, { inspectionFamillesActive, tacheEchantillonFamilles }, tacheInsp, quota] =
        await Promise.all([
          import("@/lib/redis"),
          import("@/server/seo-pilotage/inspection/echantillon-familles"),
          import("@/server/seo-pilotage/inspection/tache"),
          import("@/server/seo-pilotage/inspection/quota"),
        ]);
      if (!inspectionFamillesActive()) return { issue: "saute", motif: "eteint" };
      const b = await tacheEchantillonFamilles({
        prisma,
        magasinQuota: quota.magasinQuotaRedis(redis),
        inspecter: tacheInsp.inspecterAvecEtat,
        attendre: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
        arretDemande,
      });
      if (b.issue === "saute") {
        console.log(`[seo-pilotage-worker] echantillon-familles sauté : ${b.motif}`);
        return { issue: "saute", motif: b.motif };
      }
      // Des nombres seulement : jamais une adresse.
      console.log(
        `[seo-pilotage-worker] echantillon-familles (${mode}) : ${b.inspectees} adresse(s) inspectée(s), ` +
          `${b.echecs} échec(s), ${b.restantes} restante(s), arrêt ${b.arret}`,
      );
      return finControleGoogle(tache, b);
    }
    if (tache === "plans-du-site") {
      // Interrupteur propre `SEO_PLANS_DU_SITE_ENABLED`, lu dans la tâche AVANT tout appel réseau.
      const { plansDuSiteActif, tachePlansDuSite, tachePlansDuSiteIndex, tacheRetraitsPlans } =
        await import("@/server/seo-pilotage/plans-du-site");
      if (!plansDuSiteActif()) return { issue: "saute", motif: "eteint" };
      const { notify } = await import("@/server/notifications");
      const alerter = async (a: { titre: string; detail: string; cle: string }) => {
        const r = await notify({
          category: "MONITORING_ALERT",
          payload: { kind: "seo_plans_du_site", details: { titre: a.titre, detail: a.detail } },
          dedupKey: a.cle,
        });
        return Object.values(r.channels).includes("sent");
      };
      // P-sitemap-2 : cohérence de l'index (lecture seule, Search Console comprise).
      const i = await tachePlansDuSiteIndex({
        prisma,
        alerter,
        plansGoogle: async () => {
          const { gscListerSitemaps } = await import("@/server/content-gen/seo/gsc-client");
          const g = await gscListerSitemaps();
          return g.etat === "ok" && g.sitemaps ? g.sitemaps.map((x) => x.chemin) : null;
        },
      });
      if (i.issue === "fait") {
        console.log(
          `[seo-pilotage-worker] plans-du-site index : ${i.plans} plan(s), ${i.anomalies} anomalie(s), ${i.illisibles} illisible(s)`,
        );
      }
      // P-sitemap-8 : interrupteur propre `SEO_PLANS_CORRECTION_AUTO_ENABLED`, lu avant tout appel réseau.
      const x = await tacheRetraitsPlans({ prisma, alerter });
      if (x.issue === "fait") {
        console.log(
          `[seo-pilotage-worker] plans-du-site retraits : ${x.verifiees} vérifiée(s), ${x.retires} retirée(s), ${x.propositions} proposition(s), ${x.reintegres} réintégrée(s)`,
        );
      }
      const b = await tachePlansDuSite({ prisma, alerter });
      if (b.issue === "saute") {
        console.log(`[seo-pilotage-worker] plans-du-site sauté : ${b.motif}`);
        return { issue: "saute", motif: b.motif };
      }
      // Des nombres seulement.
      console.log(
        `[seo-pilotage-worker] plans-du-site (${mode}) : ${b.plans} plan(s) mesuré(s), ${b.alertes} alerte(s)`,
      );
      return { issue: "fait", tache };
    }
    if (tache === "etalonnage-marque") {
      const { tacheEtalonnageMarque } =
        await import("@/server/seo-pilotage/opportunites/etalonnage-marque");
      const b = await tacheEtalonnageMarque({ prisma });
      if (b.issue === "saute") {
        console.log(`[seo-pilotage-worker] etalonnage-marque sauté : ${b.motif}`);
        return { issue: "saute", motif: b.motif };
      }
      console.log(`[seo-pilotage-worker] etalonnage-marque (${mode}) : ${b.etat}`);
      return { issue: "fait", tache };
    }
    if (tache === "motifs-jour") {
      // Interrupteur propre `SEO_MOTIFS_JOUR_ENABLED`, lu dans la tâche AVANT toute lecture.
      const { motifsJourActif, tacheMotifsJour } =
        await import("@/server/seo-pilotage/motifs/compte-jour");
      if (!motifsJourActif()) return { issue: "saute", motif: "eteint" };
      const { notify } = await import("@/server/notifications");
      const b = await tacheMotifsJour({
        prisma,
        alerter: async (a) => {
          const r = await notify({
            category: "MONITORING_ALERT",
            payload: { kind: "seo_motifs", details: { titre: a.titre, detail: a.detail } },
            // La clé porte le jour : un passage rejoué le même jour ne renvoie pas le message.
            dedupKey: a.cle,
            dedupTtlSec: 24 * 3600,
          });
          return Object.values(r.channels).includes("sent");
        },
      });
      if (b.issue === "saute") {
        console.log(`[seo-pilotage-worker] motifs-jour sauté : ${b.motif}`);
        return { issue: "saute", motif: b.motif };
      }
      // Des nombres seulement : jamais une adresse.
      console.log(
        `[seo-pilotage-worker] motifs-jour (${mode}) : ${b.codes} motif(s), ${b.adresses} adresse(s), alerte ${b.alerte}`,
      );
      return { issue: "fait", tache };
    }
    if (tache === "clarity") {
      // Interrupteur et jeton lus dans la tâche AVANT toute lecture.
      const { tacheClarity } = await import("@/server/seo-pilotage/clarity/tache");
      const b = await tacheClarity({ prisma });
      if (b.issue === "saute") {
        // Motif fixe : ni jeton, ni adresse, ni corps de réponse.
        console.log(`[seo-pilotage-worker] clarity sautée : ${b.motif}`);
        return { issue: "saute", motif: b.motif };
      }
      console.log(`[seo-pilotage-worker] clarity (${mode}) : ${b.alertes.length} alerte(s)`);
      // Motifs fixes suivis de noms de mesures : jamais une adresse.
      if (b.absentes.length > 0) {
        console.warn(`[seo-pilotage-worker] clarity mesure_absente : ${b.absentes.join(", ")}`);
      }
      if (b.partielles.length > 0) {
        console.warn(`[seo-pilotage-worker] clarity mesure_partielle : ${b.partielles.join(", ")}`);
      }
      return { issue: "fait", tache };
    }
    if (tache === "sources-trafic") {
      // Interrupteur propre `SOURCES_TRAFIC_ENABLED`, lu dans la tâche AVANT toute lecture.
      const { tacheSourcesTrafic } = await import("@/server/seo-pilotage/sources-trafic/tache");
      const b = await tacheSourcesTrafic({ prisma });
      if (b.issue === "saute") {
        console.log(`[seo-pilotage-worker] sources-trafic sautée : ${b.motif}`);
        return { issue: "saute", motif: b.motif };
      }
      console.log(`[seo-pilotage-worker] sources-trafic (${mode}) : ${b.alertes.length} alerte(s)`);
      return { issue: "fait", tache };
    }
    if (tache === "propositions-motifs") {
      // Interrupteur propre `SEO_PROPOSITIONS_MOTIFS_ENABLED`, lu dans la tâche AVANT toute lecture.
      const { propositionsMotifsActif, tachePropositionsMotifs } =
        await import("@/server/seo-pilotage/propositions-motifs");
      if (!propositionsMotifsActif()) return { issue: "saute", motif: "eteint" };
      const b = await tachePropositionsMotifs({ prisma });
      if (b.issue === "saute") {
        console.log(`[seo-pilotage-worker] propositions-motifs sautée : ${b.motif}`);
        return { issue: "saute", motif: b.motif };
      }
      // Des nombres seulement : jamais une adresse.
      console.log(
        `[seo-pilotage-worker] propositions-motifs (${mode}) : ${b.propositions} proposition(s), ${b.decisions} décision(s)`,
      );
      return { issue: "fait", tache };
    }
    if (tache === "enrichis-serie") {
      // Interrupteur propre `SEO_ENRICHIS_SERIE_ENABLED`, lu dans la tâche AVANT toute lecture.
      const { tacheSerieEnrichis } = await import("@/server/seo-pilotage/enrichis/serie");
      const b = await tacheSerieEnrichis({ prisma });
      if (b.issue === "saute") {
        console.log(`[seo-pilotage-worker] enrichis-serie sautée : ${b.motif}`);
        return { issue: "saute", motif: b.motif };
      }
      // Des nombres seulement : jamais une adresse.
      console.log(
        `[seo-pilotage-worker] enrichis-serie (${mode}) : ${b.inspectees} adresse(s) lue(s), ${b.inconnues} inconnue(s)`,
      );
      return { issue: "fait", tache };
    }
    if (tache === "offres-google") {
      // Interrupteur propre `GOOGLE_INDEXING_API_ENABLED`, lu dans la tâche AVANT toute lecture.
      const [
        { tacheOffresGoogle },
        { enqueueGoogleIndexingForUrls },
        { lireQuotaGoogle, registreRetraitsGoogle },
      ] = await Promise.all([
        import("@/server/seo-pilotage/offres-google/tache"),
        import("@/server/content-gen/indexing/enqueue"),
        import("@/server/content-gen/indexing/quota-google"),
      ]);
      const b = await tacheOffresGoogle({
        prisma,
        lireQuota: () => lireQuotaGoogle(),
        retraits: registreRetraitsGoogle,
        envoyer: async (urls, entityId, evenement) => {
          const r = await enqueueGoogleIndexingForUrls({
            entityId,
            urls,
            origin: "manual",
            lifecycleEvent: evenement,
          });
          return r.googleEnqueued;
        },
      });
      if (b.issue === "saute") {
        console.log(`[seo-pilotage-worker] offres-google sautée : ${b.motif}`);
        return { issue: "saute", motif: b.motif };
      }
      // Des nombres seulement : jamais une adresse.
      console.log(
        `[seo-pilotage-worker] offres-google (${mode}) : ${b.retraits} retrait(s), ${b.envoyees} envoyée(s)`,
      );
      return { issue: "fait", tache };
    }
    if (tache === "emails-gsc") {
      // Interrupteur propre `SEO_EMAILS_GSC_ENABLED`, lu dans la tâche AVANT toute lecture et tout appel.
      const { tacheEmailsGsc } = await import("@/server/seo-pilotage/emails-gsc");
      const b = await tacheEmailsGsc({ prisma, alerter: alerterEmailsGsc });
      if (b.issue === "saute") {
        console.log(`[seo-pilotage-worker] emails-gsc sautée : ${b.motif}`);
        return { issue: "saute", motif: b.motif };
      }
      // Des nombres seulement : jamais une adresse, un objet ni un texte de message.
      console.log(
        `[seo-pilotage-worker] emails-gsc (${mode}) : ${b.lus} message(s), ${b.authentiques} de Google vérifié(s), ${b.nonProuves} non prouvé(s), ${b.illisibles} illisible(s), ${b.alertes} alerte(s), ${b.nonReconnus} non reconnu(s), ${b.enAttente} en attente`,
      );
      return { issue: "fait", tache };
    }
    if (tache === "veille-google") {
      // Interrupteur propre `SEO_VEILLE_GOOGLE_ENABLED`, lu dans la tâche AVANT tout appel réseau.
      const { tacheVeilleGoogle } = await import("@/server/seo-pilotage/incidents-google");
      const b = await tacheVeilleGoogle({ prisma });
      // Alerte de la veille documentaire (mensuelle) restée en attente : relancée chaque jour.
      const { relancerAlerteVeilleDocs } = await import("@/server/seo-pilotage/veille-docs-google");
      await relancerAlerteVeilleDocs({ prisma, alerter: alerterVeilleDocs });
      if (b.issue === "saute") {
        console.log(`[seo-pilotage-worker] veille-google sautée : ${b.motif}`);
        return { issue: "saute", motif: b.motif };
      }
      // Un nombre seulement.
      console.log(`[seo-pilotage-worker] veille-google (${mode}) : ${b.incidents} incident(s)`);
      return { issue: "fait", tache };
    }
    if (tache === "veille-docs-google") {
      // Interrupteur `SEO_VEILLE_GOOGLE_ENABLED`, lu dans la tâche AVANT tout appel réseau.
      const { tacheVeilleDocsGoogle } = await import("@/server/seo-pilotage/veille-docs-google");
      const b = await tacheVeilleDocsGoogle({ prisma, alerter: alerterVeilleDocs });
      if (b.issue === "saute") {
        console.log(`[seo-pilotage-worker] veille-docs-google sautée : ${b.motif}`);
        return { issue: "saute", motif: b.motif };
      }
      // Des nombres seulement.
      console.log(
        `[seo-pilotage-worker] veille-docs-google (${mode}) : ${b.entrees} entrée(s), ${b.nouvelles} nouvelle(s), ${b.touchent} touchent nos tables, ${b.formatsInconnus} source(s) au format inconnu`,
        `[seo-pilotage-worker] veille-docs-google (${mode}) : ${b.entrees} entrée(s), ${b.nouvelles} nouvelle(s), ${b.touchent} touchent nos tables, ${b.formatsInconnus} source(s) au format inconnu, API IA générative : ${b.apiIaGenerative}`,
      );
      return { issue: "fait", tache };
    }
    if (tache === "controle-images") {
      await lancerCompteurEquipe(prisma);
      const { tacheControleImages } = await import("@/server/seo-pilotage/images/tache");
      const b = await tacheControleImages({ prisma, attendre });
      if (b.issue === "saute") {
        console.log(`[seo-pilotage-worker] controle-images sauté : ${b.motif}`);
        return { issue: "saute", motif: b.motif };
      }
      // V5-2 : tous les plans d'images (image 200 + image/*, page dans un plan et indexable). Même
      // interrupteur, même tâche (forme de job inchangée) ; une panne ici ne fait pas échouer le reste.
      try {
        const { tacheControlePlansImages } =
          await import("@/server/seo-pilotage/images/plans-images");
        const p = await tacheControlePlansImages({ prisma, attendre });
        if (p.issue === "saute") {
          console.log(`[seo-pilotage-worker] controle-images/plans sauté : ${p.motif}`);
        } else {
          (p.defauts > 0 ? console.warn : console.log)(
            `[seo-pilotage-worker] controle-images/plans (${mode}) : ${p.couples} couple(s) page×image, ${p.sondees} image(s) sondée(s), ${p.defauts} défaut(s)`,
          );
        }
      } catch (e) {
        relancerSiArret(e);
        console.error(
          `[seo-pilotage-worker] controle-images/plans en échec : ${e instanceof Error ? e.name : "erreur"}`,
        );
      }
      // P-images-4 : poids / dimensions / LCP / lazy / srcset. Même interrupteur ; une panne ici ne fait
      // pas échouer le reste.
      try {
        const { tacheControlePoids } = await import("@/server/seo-pilotage/images/poids");
        const w = await tacheControlePoids({ prisma, attendre });
        if (w.issue === "saute") {
          console.log(`[seo-pilotage-worker] controle-images/poids sauté : ${w.motif}`);
        } else {
          (w.defauts > 0 ? console.warn : console.log)(
            `[seo-pilotage-worker] controle-images/poids (${mode}) : ${w.pages} page(s), ${w.defauts} défaut(s)`,
          );
        }
      } catch (e) {
        relancerSiArret(e);
        console.error(
          `[seo-pilotage-worker] controle-images/poids en échec : ${e instanceof Error ? e.name : "erreur"}`,
        );
      }
      // R4 : aperçus de partage, une page par gabarit. Même interrupteur, panne isolée.
      try {
        const { tacheApercus } = await import("@/server/seo-pilotage/apercus/tache");
        const a = await tacheApercus({ prisma, attendre });
        if (a.issue === "saute") {
          console.log(`[seo-pilotage-worker] controle-images/apercus sauté : ${a.motif}`);
        } else {
          (a.enDefaut > 0 ? console.warn : console.log)(
            `[seo-pilotage-worker] controle-images/apercus (${mode}) : ${a.pages} gabarit(s), ${a.enDefaut} en défaut, ${a.nonMesurees} non mesuré(s)`,
          );
        }
      } catch (e) {
        relancerSiArret(e);
        console.error(
          `[seo-pilotage-worker] controle-images/apercus en échec : ${e instanceof Error ? e.name : "erreur"}`,
        );
      }
      // Des nombres seulement : jamais une URL, un chemin ni un texte alternatif.
      (b.alertes > 0 ? console.warn : console.log)(
        `[seo-pilotage-worker] controle-images (${mode}) : ${b.pages} page(s), ${b.images} image(s), ${b.echecs} illisible(s), ${b.alertes} type(s) en alerte`,
      );
      return { issue: "fait", tache };
    }
    if (tache === "propositions" || tache === "mesure-effets" || tache === "propositions-maj") {
      const injectee =
        tache === "propositions"
          ? autres?.propositions
          : tache === "propositions-maj"
            ? autres?.propositionsMaj
            : autres?.mesureEffets;
      if (!injectee) return { issue: "saute", motif: "non_branche" };
      const b = await injectee({ prisma });
      if (b.issue === "saute") {
        console.log(`[seo-pilotage-worker] ${tache} sauté : ${b.motif}`);
        return { issue: "saute", motif: b.motif };
      }
      console.log(`[seo-pilotage-worker] ${tache} (${mode}) : fait`);
      return { issue: "fait", tache };
    }
    if (tache === "panel-geo") {
      if (!panelGeo) return { issue: "saute", motif: "panel_non_branche" };
      const b = await panelGeo({ prisma });
      if (b.issue === "saute") {
        (b.anormal ? console.warn : console.log)(
          `[seo-pilotage-worker] panel-geo sauté : ${b.motif}`,
        );
        return { issue: "saute", motif: b.motif };
      }
      // Des nombres et un motif fixe seulement : jamais une question, une URL ni une réponse.
      (b.arret ? console.warn : console.log)(
        `[seo-pilotage-worker] panel-geo (${mode}) : ${b.posees} question(s) posée(s), ${b.dejaFaites} déjà faite(s)${b.arret ? `, arrêt ${b.arret}` : ""}`,
      );
      return { issue: "fait", tache };
    }
    const r =
      tache === "ingestion-gsc"
        ? await ingestion.tacheIngestionGsc({ prisma })
        : await ingestion.tacheRattrapageGsc({ prisma, arretDemande });
    if (r.issue === "saute") {
      console.log(`[seo-pilotage-worker] ${tache} sauté : ${r.motif}`);
      return { issue: "saute", motif: r.motif };
    }
    if (r.issue === "termine") {
      console.log(`[seo-pilotage-worker] ${tache} : ${r.motif}`);
      return { issue: "fait", tache };
    }
    if (r.issue === "lot") {
      // Rattrapage : jusqu'à JOURS_PAR_PASSAGE jours. Des nombres et des codes seulement.
      const n = (k: string) => r.jours.filter((x) => x.issue === k).length;
      const echecs = r.jours.filter((x) => x.issue === "echec");
      const ligne =
        `[seo-pilotage-worker] ${tache} (${mode}) : ${r.jours.length} jour(s) traité(s), ` +
        `${n("reussi")} réussi(s), ${n("occupe") + n("abandonne") + n("deja")} ignoré(s), ` +
        `${echecs.length} échec(s)${echecs[0]?.issue === "echec" ? ` (${echecs[0].code})` : ""}, arrêt ${r.arret}`;
      (echecs.length > 0 ? console.error : console.warn)(ligne);
      return { issue: "fait", tache };
    }
    const j = r.jour;
    // Un échec de collecte est journalisé en ERREUR (visible), sans faire échouer le job : l'état
    // vit en base et le jour est repris au passage suivant.
    const journal = j.issue === "echec" || j.issue === "abandonne" ? console.error : console.warn;
    journal(
      j.issue === "reussi"
        ? `[seo-pilotage-worker] ${tache} (${mode}) ${j.jour} : ${j.pages} page(s), ${j.requetes} requête(s), ` +
            `${j.requetesFiltrees} filtrée(s), ${j.pagesIsolees} isolée(s), écart total ${j.ecartTotal ?? "inconnu"}`
        : `[seo-pilotage-worker] ${tache} ${j.jour} : ${j.issue}${j.issue === "echec" ? ` (${j.code})` : ""}`,
    );
    return { issue: "fait", tache };
  } catch (err) {
    if (err instanceof ArretTache) {
      console.warn(`[seo-pilotage-worker] ${tache} arrêtée avec le worker : suite posée`);
      return interrompre(tache, 0);
    }
    if (estTableAbsente(err)) {
      console.warn(
        `[seo-pilotage-worker] ${tache} sauté : table du pilotage absente (migration pas encore passée).`,
      );
      return { issue: "saute", motif: "tables_absentes" };
    }
    throw err;
  }
}

let workerInstance: Worker<SeoPilotageJobData> | null = null;

/**
 * BullMQ compte les départs d'un job (`ats`) et ses coupures brutales (`stc`), jamais ses progrès : un
 * passage coupé quatre fois échouait, même presque fini. Quand ce départ a contrôlé assez de pages,
 * les deux compteurs repartent de zéro. Un worker qui plante sans avancer n'arrive jamais ici : il échoue
 * toujours au 4e départ. Noms de champs vérifiés sur le vrai BullMQ (`inspection-coupures.spec.ts`).
 */
async function oublierLesDeparts(jobId: string | undefined): Promise<void> {
  const [{ redis }, { seoPilotageQueue }] = await Promise.all([
    import("@/lib/redis"),
    import("@/server/queue/queues"),
  ]);
  if (jobId && seoPilotageQueue) {
    await redis.hset(seoPilotageQueue.toKey(jobId), { ats: "0", stc: "0" });
  }
}

export function startSeoPilotageWorker(
  panelGeo?: TachePanelGeoInjectee,
  lirePagesBing?: LirePagesBingInjectee,
  autres?: TachesInjectees,
): Worker<SeoPilotageJobData> {
  if (workerInstance) return workerInstance;
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) throw new Error("REDIS_URL not set — seo-pilotage-worker cannot start");

  workerInstance = new Worker<SeoPilotageJobData>(
    SEO_PILOTAGE_QUEUE_NAME,
    async (j) => {
      // P-gsc-4 : appels Search Analytics comptés par tâche ; l'alerte part après le passage.
      let issue: Awaited<ReturnType<typeof runSeoPilotageJob>>;
      try {
        issue = await avecTacheGsc(String(j.data?.tache), () =>
          runSeoPilotageJob(
            j,
            panelGeo,
            lirePagesBing,
            autres,
            () => workerInstance?.closing !== undefined,
            { jobId: j.id, surProgres: () => oublierLesDeparts(j.id) },
          ),
        );
      } finally {
        // Aussi après un échec : c'est là qu'un quota dépassé se voit.
        await alerterQuotaGscWorker();
      }
      // V2-2 : un passage est écrit pour toute tâche connue, y compris sautée (le worker l'a bien prise).
      if (issue.issue !== "ignoree" && j.data?.tache !== "battement") {
        const { battementActif, enregistrerPassage } =
          await import("@/server/seo-pilotage/battement");
        if (battementActif()) {
          const { redis } = await import("@/lib/redis");
          await enregistrerPassage(redis, String(j.data.tache));
        }
      }
      // Écran « Aujourd'hui » : la file oublie une réussite en quelques heures (`derniers-passages.ts`).
      if (issue.issue !== "ignoree") {
        const { redis } = await import("@/lib/redis");
        await noterDernierPassage(redis, String(j.data.tache), issue);
      }
      return issue;
    },
    {
      connection: { url: redisUrl },
      // Un seul passage à la fois : l'ingestion et le rattrapage ne se chevauchent jamais.
      concurrency: 1,
      lockDuration: 600_000,
      // Un job répétable (cron) dont le verrou expire échappe à maxStalledCount et est rejoué
      // sans fin (BullMQ, moveStalledJobsToWait). maxStartedAttempts le fait échouer AVANT
      // d'appeler le traitement après 3 démarrages. File en `attempts: 1` : 3 suffit.
      maxStartedAttempts: MAX_DEMARRAGES_CRON,
      // La suite d'une inspection n'est pas répétable : avec 1 (défaut), elle échouait à la 2e coupure
      // brutale. À 2, elle en supporte autant que la tâche planifiée ; la borne reste celle du dessus.
      maxStalledCount: 2,
      removeOnComplete: { count: 50 },
      removeOnFail: { count: 100 },
    },
  );
  workerInstance.on("failed", (job, err) => {
    console.error(`[seo-pilotage-worker] job ${job?.id} failed: ${err.name}`);
    captureWorkerError("seo-pilotage", SEO_PILOTAGE_QUEUE_NAME, job, err);
  });
  return workerInstance;
}
