/**
 * Garde « aucun article sans validation humaine » (décision de Will, 2026-12-05, « OUI A »).
 *
 * AUCUN article (blog, actualités, guides, plan 365, RSS, boucle qualité, orchestrateur, dépôt)
 * ne passe en « publié » sans la validation explicite d'une personne. Ce module PUR (aucun
 * import Prisma/BullMQ) en est l'unique définition :
 *
 *  1. `validateurHumainReel` : ce qu'est un valideur. Un identifiant de compte admin (UUID) ;
 *     jamais vide, jamais un nom système (« auto », « system », « claude », « llm »…), jamais une
 *     note libre. Le worker de publication vérifie en plus que le compte existe et est actif.
 *  2. `CHEMINS_PUBLICATION_ARTICLE` : l'inventaire de TOUS les chemins du code qui créent un
 *     Article « published » ou qui le remettent « published ». Un test (voir
 *     `__tests__/chemins-publication-article.spec.ts`) parcourt les sources et échoue si un fichier
 *     écrit un Article publié sans figurer ici avec la garde exigée.
 *
 * Aucun réglage ne contourne cette règle : ni `publicationSansRelectureAutorisee` (conservé en
 * base, sans effet), ni `factoryAutoPublishAllBlogTypes` / `newsAutoPublish`, ni
 * `CONTENT_PLAN_365_PUBLICATION_AUTO`, ni la note de qualité, ni la porte qualité.
 */

/** Identifiant d'un compte admin (`AdminUser.id`, UUID). */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Noms que les circuits automatiques ont écrits ou pourraient écrire : jamais un valideur. */
const NOMS_SYSTEME =
  /^(auto|automatique|system|systeme|système|bot|cron|worker|job|queue|scheduler|llm|ia|ai|claude|gpt|openai|anthropic|plan[-_ ]?365|orchestrat|judge|juge|null|undefined|none|n\/a)/i;

/**
 * Vrai si `reviewedBy` désigne une personne : un UUID de compte, rien d'autre. Échec fermé :
 * vide, espaces, nom système, e-mail, texte libre = faux.
 */
export function validateurHumainReel(reviewedBy: unknown): reviewedBy is string {
  if (typeof reviewedBy !== "string") return false;
  const v = reviewedBy.trim();
  if (v.length === 0) return false;
  if (NOMS_SYSTEME.test(v)) return false;
  return UUID.test(v);
}

/** Garde de bout de chaîne : lève si la publication n'a pas de valideur humain réel. */
export class ValidationHumaineAbsenteError extends Error {
  constructor(contexte: string) {
    super(`validation_humaine_absente: ${contexte}`);
    this.name = "ValidationHumaineAbsenteError";
  }
}

export function exigerValidateurHumain(reviewedBy: unknown, contexte: string): string {
  if (!validateurHumainReel(reviewedBy)) throw new ValidationHumaineAbsenteError(contexte);
  return reviewedBy.trim();
}

/** Nature de la garde qu'un chemin porte. Le test vérifie la présence du marqueur dans le fichier. */
export type GardeChemin =
  /** Worker : `exigerValidateurHumain`/`validateurHumainReel` AVANT toute écriture. */
  | "valideur-reviewedBy"
  /** Action console : session admin (`requireAdmin`) ou rôle éditeur, journal d'activité. */
  | "session-admin"
  /** Script lancé À LA MAIN par l'opérateur, jamais par une tâche ni au déploiement. */
  | "script-operateur-manuel"
  /** Ne publie rien : répare un Article déjà publié sans toucher au statut. */
  | "sans-changement-de-statut";

/**
 * Fichiers qui ÉCRIVENT un Article sans jamais toucher à son statut (embeddings, fact-check,
 * tier, archivage, images, journal SEO, crible). Le test vérifie qu'aucune de leurs écritures ne
 * contient « published » ni `PublishStatus` ni (SQL brut) « status ». Tout nouveau fichier qui
 * écrit un Article doit être classé ici ou dans `CHEMINS_PUBLICATION_ARTICLE`.
 */
export const ECRITURES_ARTICLE_SANS_STATUT: readonly string[] = [
  "src/scripts/backfill-embeddings.ts",
  "src/server/content-gen/dedup/persist-article-embedding.ts",
  "src/server/content-gen/images/backfill-hero.ts",
  "src/server/queue/workers/content-fact-check-worker.ts",
  "src/server/queue/workers/content-news-lifecycle-worker.ts",
  "src/server/queue/workers/content-tier-lifecycle-worker.ts",
  "src/server/queue/workers/embeddings-backfill-worker.ts",
  "src/server/seo-pilotage/actions/annuler.ts",
  "src/server/seo-pilotage/actions/journal.ts",
  "scripts/crible-stock-articles.ts",
];

export interface CheminPublicationArticle {
  /** Chemin du fichier, relatif à la racine du dépôt. */
  readonly fichier: string;
  readonly nature: string;
  readonly garde: GardeChemin;
  /** Marqueur que le fichier doit contenir (preuve de la garde). */
  readonly marqueur: string;
}

/**
 * Inventaire exhaustif (2026-12-05) des fichiers qui écrivent `Article.status = "published"`.
 * Un fichier qui écrit un Article publié et qui n'est pas ici fait échouer le test.
 *
 * Il n'existe AUCUNE tâche qui passe un article « planifié » en « publié » : `PublishStatus`
 * ne connaît que `draft | published | archived`. Une date `publishedAt` future saisie à la main
 * dans l'éditeur du blog est un choix de la personne connectée, déjà publié au sens de la base.
 */
export const CHEMINS_PUBLICATION_ARTICLE: readonly CheminPublicationArticle[] = [
  {
    fichier: "src/server/queue/workers/content-publish-worker.ts",
    nature:
      "Worker de publication (génération, plan 365, RSS/actualités, boucle qualité, orchestrateur, dépôt, régénération) : seul créateur automatique d'Article. Sans `reviewedBy` réel, le job repasse en relecture.",
    garde: "valideur-reviewedBy",
    marqueur: "exigerValidateurHumain",
  },
  {
    fichier: "src/server/actions/content-gen/article.ts",
    nature: "Désarchivage d'un article par un administrateur (archivé → publié).",
    garde: "session-admin",
    marqueur: "requireAdmin",
  },
  {
    fichier: "src/features/admin-blog/actions.ts",
    nature:
      "Éditeur du blog : l'administrateur ou l'éditeur connecté enregistre le statut (y compris une date de publication future saisie à la main).",
    garde: "session-admin",
    marqueur: "requireAdminWrite",
  },
  {
    fichier: "prisma/seed.ts",
    nature: "Données d'exemple de développement, lancées à la main (`prisma db seed`).",
    garde: "script-operateur-manuel",
    marqueur: "prisma.article.create",
  },
  {
    fichier: "prisma/seeds/blog-fs-bootstrap.ts",
    nature:
      "Import ponctuel, à la main, d'articles écrits et versionnés dans le dépôt (déjà relus à la fusion). Jamais lancé au déploiement.",
    garde: "script-operateur-manuel",
    marqueur: "blog-fs-bootstrap",
  },
];
