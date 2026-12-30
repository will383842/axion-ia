/**
 * C2 / C2c — « Arrêter la publication faible » (docs/pilotage-seo-geo/CONCEPTION-CHAINE-EDITORIALE-IA.md § 12).
 *
 * Module PUR (aucun import Prisma/BullMQ). Une seule définition de la règle,
 * lue par le worker de génération, la boucle qualité, le worker de publication,
 * l'orchestrateur et le script des pages villes.
 *
 * Décision de Will : qualité avant volume. Un contenu généré n'est plus publié sans
 * relecture humaine. On n'accélère que si Google et les IA suivent (§ 5, passage à
 * l'automatique par type, éteint tant que la chaîne n'est pas livrée).
 *
 * ── Pourquoi une autorisation EXPLICITE et pas seulement un défaut à faux ──
 * Les interrupteurs `factoryAutoPublishAllBlogTypes` et `newsAutoPublish` valaient
 * « vrai » par défaut et la configuration `policies` enregistrée en base peut déjà
 * contenir « vrai » : changer le défaut du code ne l'arrêterait pas. L'arrêt passe donc
 * par un réglage de plus, `publicationSansRelectureAutorisee`, ABSENT = non autorisé.
 * Pour rétablir l'ancien comportement : cocher la case dans la console
 * (Contenu → Règles de publication) ; les deux interrupteurs historiques redeviennent alors
 * effectifs, tels qu'ils sont enregistrés. Rien n'est supprimé ni désindexé.
 */

import { ACTUALITES_MAX_PAR_SEMAINE_DEFAUT } from "../rss/utilite-dirigeant";
import { ARTICLES_MAX_JOUR_DEFAUT } from "../scheduler/anti-burst";

/** Sous-ensemble de `policies` (clé ContentGenConfig) utile à la décision. */
export interface PolitiquesRelecture {
  readonly factoryAutoPublishAllBlogTypes?: boolean;
  readonly newsAutoPublish?: boolean;
  /** Réglage C2 : sans lui à `true`, aucun contenu généré ne se publie sans relecture. */
  readonly publicationSansRelectureAutorisee?: boolean;
  /** « Articles par jour sous relecture » (console, Règles de publication). Absent = 3. */
  readonly articlesMaxJourSousRelecture?: number;
}

/** Bornes du réglage : au-delà de 60 (taille maximale de la file de relecture), personne ne relit. */
export const BORNES_ARTICLES_SOUS_RELECTURE = { min: 1, max: 60 } as const;

/** Valeur absente, non entière ou hors bornes : `ARTICLES_MAX_JOUR_DEFAUT` (3), comme avant. */
export function articlesMaxSousRelecture(p: PolitiquesRelecture | null | undefined): number {
  const v = p?.articlesMaxJourSousRelecture;
  const { min, max } = BORNES_ARTICLES_SOUS_RELECTURE;
  return typeof v === "number" && Number.isInteger(v) && v >= min && v <= max
    ? v
    : ARTICLES_MAX_JOUR_DEFAUT;
}

/** Plafond du jour hérité (même valeur que `DEFAULT_DAILY_GENERATION_CAP`, sans import circulaire). */
const PLAFOND_HERITE_DEFAUT = 20;

export function sansRelectureAutorisee(p: PolitiquesRelecture | null | undefined): boolean {
  return p?.publicationSansRelectureAutorisee === true;
}

export function relectureObligatoire(p: PolitiquesRelecture | null | undefined): boolean {
  return !sansRelectureAutorisee(p);
}

/**
 * Plan 365 (docs/contenu/PROD-365-BRANCHEMENT.md § 8.3) : un contenu né du plan éditorial
 * exige une relecture humaine QUELLE QUE SOIT la politique (la case « sans relecture » ne
 * peut pas le libérer ; seule une PR le peut). Vrai si `inputPayload.plan365` est un objet.
 */
export function relectureExigeeParOrigine(inputPayload: unknown): boolean {
  if (typeof inputPayload !== "object" || inputPayload === null) return false;
  const p = (inputPayload as { plan365?: unknown }).plan365;
  return typeof p === "object" && p !== null && !Array.isArray(p);
}

/** Blog (tous types hors actualités RSS) : auto-publication seulement si autorisée ET activée. */
export function autoPublicationBlogActive(p: PolitiquesRelecture | null | undefined): boolean {
  return sansRelectureAutorisee(p) && p?.factoryAutoPublishAllBlogTypes === true;
}

/** Actualités RSS : idem. */
export function autoPublicationNewsActive(p: PolitiquesRelecture | null | undefined): boolean {
  return sansRelectureAutorisee(p) && p?.newsAutoPublish === true;
}

/**
 * Tier d'un contenu à sa publication. Une approbation humaine (`reviewedBy` posé par la
 * console) reste un feu vert délibéré : indexable. Un contenu jamais relu ne naît plus
 * indexable (il reste en ligne, `noindex,follow`, et le cycle de vie le promeut selon ses
 * résultats). En pratique, tant que la relecture est obligatoire, un contenu non relu
 * n'arrive même pas jusque-là (filet du worker de publication).
 */
export function tierNaissancePublication(input: {
  readonly reviewedBy: string | null | undefined;
  /**
   * Décision du propriétaire (2026-12-05, Q2) : SEUL cas sans relecture humaine qui naît
   * indexable — un article du plan 365 publié automatiquement après que la vérification des
   * faits ET la porte qualité ont réussi. Ce booléen ne doit JAMAIS venir de l'entrée du job :
   * l'appelant le calcule au moment de publier, par `doubleConditionPlan365Verifiee`, depuis
   * la sortie générée par le serveur et le verdict de la porte rendu à l'instant. Absent = faux.
   */
  readonly doubleConditionPlan365Verifiee?: boolean;
  /**
   * Décision du 2026-12-13 : même règle pour tout article de blog (hors actualités RSS), calculée
   * par `doubleConditionArticleVerifiee` côté serveur. Additif ; jamais issu de l'entrée du job.
   */
  readonly doubleConditionArticleVerifiee?: boolean;
}): "tier_1_indexable" | "tier_2_noindex_follow" {
  if (typeof input.reviewedBy === "string" && input.reviewedBy.trim().length > 0) {
    return "tier_1_indexable";
  }
  return input.doubleConditionPlan365Verifiee === true ||
    input.doubleConditionArticleVerifiee === true
    ? "tier_1_indexable"
    : "tier_2_noindex_follow";
}

/**
 * Plafond de génération du jour. Relecture obligatoire : au plus `articlesMaxSousRelecture`
 * (3 par défaut, réglable en console), sinon la file de relecture sature. Ne relève jamais un plafond déjà plus bas.
 * Retour arrière : plafond d'avant (clé stockée, sinon 20).
 */
export function plafondGenerationEffectif(
  cap: { readonly maxPerDay?: number } | null | undefined,
  politiques: PolitiquesRelecture | null | undefined,
  /**
   * Vrai quand `CONTENT_PLAN_365_PUBLICATION_AUTO` est allumé : la voie du plan 365 est alors
   * publiée sans humain (vérification des faits ET porte qualité bloquantes, rejouées à la
   * publication) ; la file de relecture ne sature pas, le plafond de 3 ne la concerne plus.
   * Ne concerne que ce plafond : les campagnes et les actualités gardent leur bride.
   */
  plan365PublicationAuto = false,
): number {
  const brut = cap?.maxPerDay;
  const herite =
    typeof brut === "number" && Number.isFinite(brut) && brut > 0 ? brut : PLAFOND_HERITE_DEFAUT;
  if (plan365PublicationAuto) return herite;
  return relectureObligatoire(politiques)
    ? Math.min(herite, articlesMaxSousRelecture(politiques))
    : herite;
}

/**
 * Plafond des actualités RSS du jour. Les actualités neuves ne comptent plus dans le budget global de
 * l'orchestrateur (`countConsumedToday`) ; sous relecture obligatoire elles restent bornées à
 * `ARTICLES_MAX_JOUR_DEFAUT - 1` pour ne pas saturer la file de relecture. 0 = pause RSS, jamais relevé. Retour arrière :
 * plafond d'avant.
 */
export function plafondActualitesEffectif(
  rssMaxPerDay: number | undefined,
  politiques: PolitiquesRelecture | null | undefined,
): number {
  const brut = rssMaxPerDay ?? 5;
  if (brut <= 0) return 0;
  return relectureObligatoire(politiques) ? Math.min(brut, ARTICLES_MAX_JOUR_DEFAUT - 1) : brut;
}

/**
 * Plafond des actualités RSS sur 7 jours glissants (`policies.rssMaxPerWeek`). Entier de 0 à 7,
 * défaut 5 ; 0 = pause. Valeur absente, non numérique ou hors bornes : ramenée au défaut / aux
 * bornes. Un décimal est arrondi vers le bas.
 */
export function plafondActualitesSemaineEffectif(rssMaxPerWeek: unknown): number {
  if (typeof rssMaxPerWeek !== "number" || !Number.isFinite(rssMaxPerWeek))
    return ACTUALITES_MAX_PAR_SEMAINE_DEFAUT;
  return Math.min(7, Math.max(0, Math.floor(rssMaxPerWeek)));
}

/**
 * C2c — pages villes gabaritées (`ville-hub-copy`). Une copie générée reste « generated »
 * (page non rendue ; la validation passe par une mise à jour manuelle du statut en base, aucune action console n'existe encore) ; l'auto-approbation sur la note
 * n'a lieu que si `VILLES_AUTO_APPROBATION_ACTIVE=true` (retour arrière, sans déploiement).
 */
export function statutPageVilleApresGeneration(input: {
  readonly qualityScore: number;
  readonly seuil: number;
  readonly env: Readonly<Record<string, string | undefined>>;
}): "generated" | "approved" {
  if (input.env.VILLES_AUTO_APPROBATION_ACTIVE !== "true") return "generated";
  return input.qualityScore >= input.seuil ? "approved" : "generated";
}
