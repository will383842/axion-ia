/**
 * C2 / C2c — « Arrêter la publication faible » (docs/pilotage-seo-geo/CONCEPTION-CHAINE-EDITORIALE-IA.md § 12).
 *
 * Module PUR (aucun import Prisma/BullMQ). Une seule définition de la règle,
 * lue par le worker de génération, la boucle qualité, le worker de publication,
 * l'orchestrateur et le script des pages villes.
 *
 * Décision de Will (2026-12-05, « OUI A ») : AUCUN article ne se publie sans la validation
 * explicite d'une personne. La règle n'a plus d'exception :
 *  - `publicationSansRelectureAutorisee` (case console) reste enregistré en base mais n'a
 *    AUCUN effet ; les interrupteurs historiques `factoryAutoPublishAllBlogTypes` et
 *    `newsAutoPublish` non plus (rien n'est supprimé, rien ne se lit) ;
 *  - la double condition du plan 365 (`CONTENT_PLAN_365_PUBLICATION_AUTO`) est neutralisée
 *    (voir plan-365/publication-auto.ts) ;
 *  - le worker de publication exige un valideur humain réel (`validation-humaine.ts`).
 */

import { ARTICLES_MAX_JOUR_DEFAUT } from "../scheduler/anti-burst";
import { validateurHumainReel } from "./validation-humaine";

/** Sous-ensemble de `policies` (clé ContentGenConfig) utile à la décision. */
export interface PolitiquesRelecture {
  readonly factoryAutoPublishAllBlogTypes?: boolean;
  readonly newsAutoPublish?: boolean;
  /** Conservé en base, SANS EFFET (2026-12-05) : aucun contenu ne se publie sans validation humaine. */
  readonly publicationSansRelectureAutorisee?: boolean;
}

/** Plafond du jour hérité (même valeur que `DEFAULT_DAILY_GENERATION_CAP`, sans import circulaire). */
const PLAFOND_HERITE_DEFAUT = 20;

/**
 * Toujours faux. Le réglage `publicationSansRelectureAutorisee` est conservé en base mais ne
 * libère plus rien (décision de Will, 2026-12-05). Le paramètre n'est lu que pour la signature.
 */
export function sansRelectureAutorisee(_p: PolitiquesRelecture | null | undefined): boolean {
  return false;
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

/** Blog : plus aucune auto-publication (toujours faux ; réglage conservé sans effet). */
export function autoPublicationBlogActive(p: PolitiquesRelecture | null | undefined): boolean {
  return sansRelectureAutorisee(p) && p?.factoryAutoPublishAllBlogTypes === true; // toujours faux
}

/** Actualités RSS : idem, toujours faux. */
export function autoPublicationNewsActive(p: PolitiquesRelecture | null | undefined): boolean {
  return sansRelectureAutorisee(p) && p?.newsAutoPublish === true;
}

/**
 * Tier d'un contenu à sa publication. Une approbation humaine (`reviewedBy` posé par la
 * console) est un feu vert délibéré : indexable. Sans valideur réel, tier 2 (`noindex,follow`) :
 * ce cas ne devrait plus arriver (le worker de publication refuse), le tier reste la prudence.
 * Il n'existe plus de naissance indexable sans humain (la double condition du plan 365 est retirée).
 */
export function tierNaissancePublication(input: {
  readonly reviewedBy: string | null | undefined;
}): "tier_1_indexable" | "tier_2_noindex_follow" {
  return validateurHumainReel(input.reviewedBy) ? "tier_1_indexable" : "tier_2_noindex_follow";
}

/**
 * Plafond de génération du jour. Relecture obligatoire : au plus `ARTICLES_MAX_JOUR_DEFAUT`
 * (3), sinon la file de relecture sature. Ne relève jamais un plafond déjà plus bas.
 * Retour arrière : plafond d'avant (clé stockée, sinon 20).
 */
export function plafondGenerationEffectif(
  cap: { readonly maxPerDay?: number } | null | undefined,
  politiques: PolitiquesRelecture | null | undefined,
): number {
  const brut = cap?.maxPerDay;
  const herite =
    typeof brut === "number" && Number.isFinite(brut) && brut > 0 ? brut : PLAFOND_HERITE_DEFAUT;
  return relectureObligatoire(politiques) ? Math.min(herite, ARTICLES_MAX_JOUR_DEFAUT) : herite;
}

/**
 * Plafond des actualités RSS du jour. Les actualités comptent dans le budget global de
 * l'orchestrateur : sous relecture obligatoire elles laissent au moins 1 place aux articles de
 * campagne (`ARTICLES_MAX_JOUR_DEFAUT - 1`). 0 = pause RSS, jamais relevé. Retour arrière :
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
