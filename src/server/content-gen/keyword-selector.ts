/**
 * Content Generator — Keyword Selector (B.5 P1.5 2026-05-21).
 *
 * Selectionne le prochain keyword a utiliser pour un type de contenu donne,
 * en privilegiant la rotation equitable (lastUsedAt ASC NULLS FIRST) pour
 * maximiser la couverture de la longue traine.
 *
 * Deux modes :
 *  1. DB mode (production) : table `keywords` seedee (747 seeds via
 *     prisma/seeds/content-gen/seed-keywords.ts). Reservation atomique via
 *     `UPDATE ... WHERE id = (SELECT ... FOR UPDATE SKIP LOCKED LIMIT 1)
 *     RETURNING term` — pattern canonique Postgres pour file de travail
 *     concurrente sans doublons sur N workers paralleles.
 *  2. Fallback in-memory : si DB vide/unavailable, on puise dans les seeds
 *     en memoire avec compteur round-robin par module.
 *
 * Utilisation dans les generators :
 *   if (!input.primaryKeyword) {
 *     input.primaryKeyword = await selectKeyword({ vertical: 'audits' });
 *   }
 */

import { Prisma } from "../../../prisma/generated/client";
import { prisma } from "@/lib/prisma";
import type { SearchIntent } from "../../../prisma/generated/client";
import { ALL_KEYWORD_SEEDS } from "@/content/keywords/master";
import type { KeywordModule } from "@/content/keywords/types";
import { generateGeoKeywords } from "./keyword-templates";
import type { CityRef } from "./keyword-templates";
import { evaluerSujetCible } from "./sujet-cible";
import {
  chargerMotsClesDejaVises,
  motCleDejaVise,
  noterMotCleAttribue,
} from "./lib/mot-cle-deja-vise";
import type { MotsClesDejaVises } from "./lib/mot-cle-deja-vise";
import { MOTIF_QUESTION_DIRIGEANT_SQL } from "./questions-dirigeants";
import { chargerCorpusCampagne, doublonDeCampagne } from "./lib/garde-doublon-campagne";
import { ciblesActives } from "./keywords-cibles";
import type { ContenuExistant } from "./quality/garde-doublon-sujet";

// ── Mapping vertical (ServiceSector) → KeywordModule ─────────────────────────

const VERTICAL_TO_MODULE: Record<string, KeywordModule> = {
  audits: "audit",
  interventions_formations: "interventions-formations",
  implementations: "implementation",
  un_a_un: "coaching-1-to-1",
  sites_web_augmentes: "codage-developpement",
  // Fallback generique pour les jobs sans secteur cible.
  transversal: "transversal",
};

// ── Round-robin in-memory fallback ─────────────────────────────────────────────

const inMemoryCounters = new Map<string, number>();

function selectFromMemory(
  vertical: string,
  vises: MotsClesDejaVises,
  estDoublon: (terme: string) => boolean = () => false,
): string | null {
  const mod = VERTICAL_TO_MODULE[vertical] ?? "transversal";
  const pool = ALL_KEYWORD_SEEDS.filter((s) => s.module === mod);
  const source = pool.length > 0 ? pool : ALL_KEYWORD_SEEDS;
  if (source.length === 0) return null;
  const cle = pool.length > 0 ? mod : "__all";
  // Les sujets hors cible (cf. sujet-cible.ts) sont sautés ; si tout le pool est
  // hors cible on rend null plutôt qu'un sujet de luxe.
  for (let essai = 0; essai < source.length; essai++) {
    const idx = (inMemoryCounters.get(cle) ?? 0) % source.length;
    inMemoryCounters.set(cle, idx + 1);
    const kw = source[idx]?.keyword;
    if (kw && evaluerSujetCible(kw).accepte && !motCleDejaVise(kw, vises) && !estDoublon(kw))
      return kw;
  }
  return null;
}

/**
 * Nombre maximal de candidats écartés par le filtre de sujets avant d'abandonner
 * le vivier en base pour ce tirage (repli géo puis mémoire).
 */
const MAX_SUJETS_ECARTES = 8;

/** Reset du compteur in-memory — tests uniquement. */
export function __resetInMemoryCounters(): void {
  inMemoryCounters.clear();
}

// ── Interface publique ────────────────────────────────────────────────────────

export interface SelectKeywordOptions {
  /** Vertical Axion-IA (ServiceSector slug). Ex: 'audits', 'interventions_formations'. */
  readonly vertical: string;
  /** ContentType hint pour affiner la selection (optionnel). */
  readonly contentType?: string;
  /**
   * Phase 6 Sprint Perfection 2026-05-22 — ville pour la synthèse géo de repli.
   *
   * ⚠️ 2026-08-15 : ce champ ne court-circuite PLUS le vivier en base. La
   * synthèse géo n'intervient qu'en REPLI, quand le vivier est épuisé pour la
   * verticale — l'usage pour lequel elle a été écrite (villes tier 3/4 non
   * seedées). Le placer en tête laissait 1 835 mots-clés inutilisés et
   * plafonnait la diversité à ~7 angles par ville.
   */
  readonly city?: CityRef;
  /**
   * Graine de rotation pour la synthèse géo de repli (2026-08-15).
   *
   * Le compteur en mémoire du process repart de zéro à chaque redémarrage du
   * worker : après un redéploiement, chaque ville reprenait au premier gabarit.
   * Passer une valeur stable et croissante (le `slotIndex` du job) rend la
   * rotation reproductible et insensible aux redémarrages.
   */
  readonly rotationSeed?: number;
  /**
   * P1-8 — ID de la campagne appelante (ContentGenJob.campaignId).
   *
   * Quand fourni, la sélection DB est ISOLÉE au pool de cette campagne PLUS le
   * pool partagé/global (`campaign_id IS NULL`) via la migration
   * 20260625120100_keyword_campaign_id. Sans `campaignId`, comportement
   * historique inchangé (tous les pools, null inclus). Sert aussi de scope au
   * log structuré `keyword_select_exhausted` (observabilité).
   */
  readonly campaignId?: string;
  /**
   * R2 — id du job qui cherche son mot-clé. Il est exclu de la lecture des mots-clés déjà
   * visés (il ne se compte pas lui-même : une relance doit retrouver son mot-clé), et le
   * mot-clé rendu lui est attribué dans le cache du processus.
   */
  readonly jobId?: string;
  /**
   * F117b — appelé avec l'erreur quand la lecture en base échoue (le repli géo/mémoire
   * s'applique quand même). Permet à l'appelant de distinguer « vivier vide » de « base
   * en panne » quand rien n'est rendu. Jamais appelé si la base répond (même vide).
   */
  readonly surErreurBase?: (e: unknown) => void;
  /**
   * C31 — diagnostic : appelé en fin de tirage avec le nombre de sujets sautés parce qu'ils
   * doublonnent un article publié, un job en file ou un titre 2027 (0 si aucun). Un signal
   * défaillant ne casse jamais la sélection.
   */
  readonly surSujetsSautes?: (nombre: number) => void;
}

interface AtomicSelectResult {
  readonly term: string;
  readonly search_intent: string | null;
  readonly cluster_id: string | null;
}

/**
 * Résultat enrichi de la sélection : le `term` (mot-clé) + ses métadonnées
 * structurées (table `keywords`). `searchIntent`/`clusterId` sont `null` en
 * mode fallback in-memory ou géo (les seeds ne portent pas ces colonnes).
 */
export interface SelectedKeyword {
  readonly term: string;
  /** Intent natif du mot-clé (colonne `search_intent`), si défini. */
  readonly searchIntent: string | null;
  /** Cluster sémantique (colonne `cluster_id`) — anti-cannibalisation. */
  readonly clusterId: string | null;
}

// ── SUJ-S2 : mot-clé selon le type d'article ───────────────────────────────────

const COMPARATIFS = ["comparatif", "commercial_investigation"] as const;
const REPONSES = ["informationnel", "informational", "aeo", "ai_overview", "featured_snippet"];

const INTENTIONS_PAR_TYPE: Readonly<Record<string, readonly string[]>> = {
  comparison: COMPARATIFS,
  vs_comparator: COMPARATIFS,
  alternative_to: COMPARATIFS,
  top_x_in_y: COMPARATIFS,
  faq_standalone: REPONSES,
  qa_derived: REPONSES,
  glossary_term: REPONSES,
  what_is_x: REPONSES,
  landing_ville: ["transactionnel", "transactional", "local"],
};

const TYPES_DEFINITION: ReadonlySet<string> = new Set(["what_is_x", "glossary_term"]);

/**
 * Premier critère de tri du vivier quand `SUJETS_MOTCLE_PAR_TYPE_ENABLED` est allumé (ÉTEINT par
 * défaut). Une préférence, pas un filtre : faute de mot-clé adapté, l'ordre habituel s'applique.
 * Seuls les mots-clés adaptés non pris depuis 90 jours passent devant : sinon les quelques mêmes
 * seraient retirés sans fin (dont les sujets déjà visés, consommés puis écartés).
 */
function ordreParType(contentType: string | undefined): Prisma.Sql {
  if (process.env.SUJETS_MOTCLE_PAR_TYPE_ENABLED !== "true" || !contentType) return Prisma.empty;
  const intentions = INTENTIONS_PAR_TYPE[contentType];
  if (!intentions) return Prisma.empty;
  const libre = Prisma.sql`(k.last_used_at IS NULL OR k.last_used_at < NOW() - INTERVAL '90 days')`;
  const definition = TYPES_DEFINITION.has(contentType)
    ? Prisma.sql`CASE WHEN k.term ILIKE 'qu''est-ce%' AND ${libre} THEN 0 ELSE 1 END,`
    : Prisma.empty;
  return Prisma.sql`${definition}
                 CASE WHEN k.search_intent IN (${Prisma.join([...intentions])}) AND ${libre} THEN 0 ELSE 1 END,`;
}

// ── SUJ-S3 : volume de recherche avant ancienneté ──────────────────────────────

/**
 * Critère placé juste avant « le plus ancien » quand `SUJETS_VOLUME_PRIORITAIRE_ENABLED` est allumé
 * (ÉTEINT par défaut). Seul un volume connu et positif compte : inconnu (ou zéro) laisse l'ordre
 * actuel. Même garde de 90 jours que SUJ-S2, sinon les plus gros volumes reviendraient sans fin.
 */
function ordreParVolume(): Prisma.Sql {
  if (process.env.SUJETS_VOLUME_PRIORITAIRE_ENABLED !== "true") return Prisma.empty;
  return Prisma.sql`CASE WHEN k.search_volume > 0 AND (k.last_used_at IS NULL OR k.last_used_at < NOW() - INTERVAL '90 days') THEN k.search_volume END DESC NULLS LAST,`;
}

// ── SUJ-S1 : priorité 1 d'abord ────────────────────────────────────────────────

/**
 * Avec `SUJETS_CIBLES_ENABLED` allumé (ÉTEINT par défaut), les mots-clés de priorité 1 non pris
 * depuis 90 jours passent devant. Éteint, la requête ne nomme pas les nouvelles colonnes.
 */
function ordreParPriorite(): Prisma.Sql {
  if (!ciblesActives()) return Prisma.empty;
  return Prisma.sql`CASE WHEN k.priorite = 1 AND (k.last_used_at IS NULL OR k.last_used_at < NOW() - INTERVAL '90 days') THEN 0 ELSE 1 END,`;
}

/**
 * Sélectionne le prochain keyword + ses métadonnées (intent + cluster).
 *
 * Lock atomique Postgres : `FOR UPDATE OF k SKIP LOCKED` garantit que 2 workers
 * parallèles ne réservent jamais le même keyword (content-gen-worker concurrence
 * 5-10).
 *
 * Anti-cannibalisation (2026-06-25) : l'`ORDER BY` privilégie d'abord le CLUSTER
 * le moins récemment utilisé (`cluster_last ASC NULLS FIRST`), puis la rotation
 * équitable par mot-clé. Effet : on étale la génération sur tous les clusters
 * sémantiques d'une vertical avant de réutiliser un cluster déjà couvert → on
 * évite de produire 2 articles concurrents sur la même intention de cluster
 * (cannibalisation SEO). Les mots-clés sans cluster (NULL) restent prioritaires
 * (NULLS FIRST), donc comportement inchangé pour eux.
 *
 * Retourne `null` si aucun keyword disponible (DB vide + seeds vides).
 * Fire-and-forget safe : les erreurs DB sont absorbées, fallback in-memory.
 */
export async function selectKeywordRich(
  options: SelectKeywordOptions,
): Promise<SelectedKeyword | null> {
  const { vertical, campaignId, city, rotationSeed, jobId, surErreurBase, surSujetsSautes } =
    options;
  const preferenceType = ordreParType(options.contentType);
  const preferenceVolume = ordreParVolume();
  const preferencePriorite = ordreParPriorite();

  // ⚠️ Fix 2026-08-15 — le mode géo était placé ICI, AVANT la base, et il
  // court-circuitait donc le vivier pour TOUT job portant une ville.
  //
  // Conséquence mesurée en production : les 1 835 mots-clés longue traîne du
  // vivier n'avaient JAMAIS servi (aucun `usage_count`, aucune date d'usage,
  // aucun verrou), et seuls 12 jobs sur 2 319 portaient un mot-clé. Or presque
  // tous les jobs de campagne portent une ville : ils tombaient tous sur le
  // générateur géo et ses ~7 gabarits par verticale. Le générateur disposait
  // donc d'environ sept angles par ville — après quoi tout nouveau contenu était
  // mécaniquement un doublon. C'est ce qui produisait 73 % de rejets « même
  // sujet qu'un article existant », et c'est ce qui plafonnait le rendement
  // autour de 30 %.
  //
  // Le mode géo n'a jamais été conçu pour ça : son commentaire d'origine dit
  // « villes tier 3/4 NON SEEDÉES en DB ». Il redevient donc ce qu'il devait
  // être — un REPLI, quand le vivier est épuisé pour la verticale.
  //
  // Cela restaure l'intention explicite de la décision du 2026-06-14 (cf.
  // en-tête de `content-orchestrator-worker.ts`) : le mot-clé porte le SUJET,
  // la ville porte la LOCALISATION séparément via `anchorVilleSlug`. Les
  // mots-clés du vivier sont d'ailleurs non-géo (`is_local = false`), donc
  // aucune régression géographique : la ville reste appliquée par le générateur.

  // P1-8 (2026-06-25) — Isolation de pool par campagne. Quand un `campaignId`
  //  est fourni, on restreint la sélection aux mots-clés DE cette campagne PLUS
  //  le pool partagé/global (`campaign_id IS NULL`) : ainsi une campagne dispose
  //  de ses keywords dédiés tout en conservant l'accès au socle commun.
  //  Rétro-compat stricte : sans `campaignId`, AUCUN prédicat campagne n'est
  //  ajouté → la requête est BYTE-POUR-BYTE l'historique (tous pools confondus,
  //  null inclus). `Prisma.empty` ne produit aucun SQL.
  const campaignFilter = campaignId
    ? Prisma.sql`AND (k.campaign_id = ${campaignId} OR k.campaign_id IS NULL)`
    : Prisma.empty;

  // 1. Tentative DB mode avec lock atomique + rotation cluster-aware (Postgres).
  //    Le LEFT JOIN sur l'agrégat `c` calcule, par cluster, la dernière
  //    utilisation (toutes verticals). `FOR UPDATE OF k` ne verrouille QUE la
  //    ligne keyword `k` (pas le côté nullable de l'outer join, interdit en PG).
  let vivierVide = false;

  // R2 — requêtes déjà visées par un contenu (intentions + jobs en cours/relecture/publiés),
  // lues UNE fois par tirage, comparées par `normaliserRequete`. Lecture en échec ou base
  // muette : filtre vide, comportement historique (une ligne de journal est écrite).
  const vises = await chargerMotsClesDejaVises(jobId);

  // C31 — anti-doublon de campagne : mêmes règles que la chaîne plan 365 / liste 2027 (articles
  // publiés, jobs en file, titres 2027). Un sujet trop proche est sauté comme un sujet hors cible
  // (le candidat est déjà réservé, il passe en fin de rotation) ; la boucle reste bornée par
  // MAX_SUJETS_ECARTES et le repli existant (vivier épuisé, F120) est inchangé.
  let corpusDoublon: ReadonlyArray<ContenuExistant> = [];
  try {
    corpusDoublon = await chargerCorpusCampagne(jobId);
  } catch {
    corpusDoublon = [];
  }
  let sautesDoublon = 0;
  const estDoublon = (terme: string): boolean => {
    const d = doublonDeCampagne(terme, corpusDoublon);
    if (!d) return false;
    sautesDoublon += 1;
    console.warn(
      JSON.stringify({
        event: "keyword_doublon_campagne_saute",
        term: terme,
        regle: d.regle,
        detail: d.detail,
        vertical,
        campaignId: campaignId ?? null,
        timestamp: new Date().toISOString(),
      }),
    );
    return true;
  };
  const rendre = <T>(r: T): T => {
    try {
      surSujetsSautes?.(sautesDoublon);
    } catch {
      // un signal défaillant ne doit jamais casser la sélection
    }
    return r;
  };

  try {
    // Filtre de sujets hors cible (audit blog 24/10/2026) : un candidat écarté
    // est déjà réservé par l'UPDATE atomique (usage_count + 1, last_used_at =
    // NOW) : il passe donc en fin de rotation et ne revient pas au tirage
    // suivant. R2 : écarter AVANT l'UPDATE n'est pas simple — le candidat est choisi
    // dans la sous-requête SQL, la comparaison « déjà visé » est en JS (normaliserRequete),
    // et sans cette consommation la boucle retomberait sur la même ligne à chaque essai. Rien n'est supprimé ni modifié d'autre dans la table.
    for (let essai = 0; essai < MAX_SUJETS_ECARTES; essai++) {
      const rows = await prisma.$queryRaw<readonly AtomicSelectResult[]>(Prisma.sql`
      UPDATE keywords
      SET usage_count = usage_count + 1,
          last_used_at = NOW()
      WHERE id = (
        SELECT k.id FROM keywords k
        LEFT JOIN (
          SELECT cluster_id, MAX(last_used_at) AS cluster_last
          FROM keywords
          WHERE cluster_id IS NOT NULL
          GROUP BY cluster_id
        ) c ON c.cluster_id = k.cluster_id
        WHERE k.vertical = ${vertical}
        ${campaignFilter}
        ORDER BY ${preferenceType}
                 ${preferencePriorite}
                 c.cluster_last ASC NULLS FIRST,
                 CASE WHEN k.term ~* ${MOTIF_QUESTION_DIRIGEANT_SQL} THEN 0 ELSE 1 END,
                 ${preferenceVolume}
                 k.last_used_at ASC NULLS FIRST,
                 k.search_volume DESC NULLS LAST,
                 k.usage_count ASC,
                 k.term ASC
        FOR UPDATE OF k SKIP LOCKED
        LIMIT 1
      )
      RETURNING term, search_intent, cluster_id
    `);
      const row = rows[0];
      if (!row?.term) {
        vivierVide = true;
        break;
      }
      if (motCleDejaVise(row.term, vises)) {
        console.warn(
          JSON.stringify({
            event: "keyword_deja_vise_ecarte",
            term: row.term,
            vertical,
            campaignId: campaignId ?? null,
            timestamp: new Date().toISOString(),
          }),
        );
        continue;
      }
      const verdict = evaluerSujetCible(row.term);
      if (verdict.accepte) {
        if (estDoublon(row.term)) continue;
        noterMotCleAttribue(row.term, jobId);
        return rendre({
          term: row.term,
          searchIntent: row.search_intent ?? null,
          clusterId: row.cluster_id ?? null,
        });
      }
      console.warn(
        JSON.stringify({
          event: "keyword_sujet_ecarte",
          term: row.term,
          raison: verdict.raison,
          vertical,
          campaignId: campaignId ?? null,
          timestamp: new Date().toISOString(),
        }),
      );
    }
    // DB vide pour cette vertical → exhaustion. Si la sélection était scopée à
    // une campagne, on émet un warn observable (fail-open : pas de throw, on
    // continue vers le fallback in-memory du pool global).
    if (vivierVide && campaignId) {
      console.warn(
        JSON.stringify({
          event: "keyword_select_exhausted",
          scope: "campaign",
          campaignId,
          vertical,
          timestamp: new Date().toISOString(),
          message:
            "Pool de mots-clés de la campagne épuisé/verrouillé (campagne + global) — fallback in-memory",
        }),
      );
    }
    // DB vide pour cette vertical → fallback géo puis in-memory.
  } catch (e) {
    // DB unavailable (build SSG, tests, bootstrap) → fallback géo puis in-memory.
    // F117b : l'erreur est signalée à l'appelant, qui décide (le repli ne change pas).
    try {
      surErreurBase?.(e);
    } catch {
      // un signal défaillant ne doit jamais casser la sélection
    }
  }

  // 2. REPLI géo — le vivier est épuisé (ou injoignable) pour cette verticale.
  //    C'est l'usage pour lequel ce mode a été écrit : les villes tier 3/4 non
  //    seedées en base. Pas de métadonnées intent/cluster (terme synthétisé).
  if (city) {
    const geoKws = generateGeoKeywords(vertical, city);
    if (geoKws.length > 0) {
      // Rotation DÉTERMINISTE (fix 2026-08-15). Le compteur en mémoire du
      // process repartait de zéro à chaque redémarrage du worker : après un
      // redéploiement, chaque ville reprenait au premier gabarit et produisait
      // le même sujet qu'avant. `rotationSeed` (le slotIndex du job, stable et
      // croissant) donne une rotation reproductible qui survit aux
      // redémarrages. Sans graine, on retombe sur le compteur mémoire.
      let index: number;
      if (rotationSeed !== undefined) {
        index = rotationSeed;
      } else {
        const key = `geo_${vertical}_${city.name}`;
        index = inMemoryCounters.get(key) ?? 0;
        inMemoryCounters.set(key, index + 1);
      }
      // Premier gabarit de la rotation qui vise la cible (ex. ville interdite
      // comme Grenoble, jamais en communication, donc sauté).
      for (let k = 0; k < geoKws.length; k++) {
        const kw = geoKws[(index + k) % geoKws.length];
        if (kw && evaluerSujetCible(kw).accepte && !motCleDejaVise(kw, vises) && !estDoublon(kw)) {
          noterMotCleAttribue(kw, jobId);
          return rendre({ term: kw, searchIntent: null, clusterId: null });
        }
      }
    }
  }

  // 3. Fallback in-memory depuis les seeds (pas de métadonnées intent/cluster).
  const memTerm = selectFromMemory(vertical, vises, estDoublon);

  // P2-4 — Log structure si tous les keywords sont epuises (DB vide + seeds vides).
  if (memTerm === null) {
    console.warn(
      JSON.stringify({
        event: "keyword_select_exhausted",
        campaignId: campaignId ?? null,
        vertical,
        timestamp: new Date().toISOString(),
        message: "Tous les keywords de cette campagne sont epuises ou verrouilles",
      }),
    );
    return rendre(null);
  }

  noterMotCleAttribue(memTerm, jobId);
  return rendre({ term: memTerm, searchIntent: null, clusterId: null });
}

/**
 * Variante rétro-compatible : retourne uniquement le `term` (string|null).
 * Conserve la signature historique pour les appelants qui n'ont pas besoin
 * des métadonnées. Délègue à `selectKeywordRich`.
 */
export async function selectKeyword(options: SelectKeywordOptions): Promise<string | null> {
  const r = await selectKeywordRich(options);
  return r?.term ?? null;
}

// ── Garde-fou intent (2026-06-25) ───────────────────────────────────────────────

/**
 * Normalise l'intent BRUT de la table `keywords` (vocabulaire mixte FR/custom du
 * seed : "transactionnel", "informationnel", "aeo", "comparatif", "sectoriel",
 * "benefice", "partenaire"…) vers l'enum `SearchIntent`. Retourne `null` pour les
 * valeurs sans intent de recherche propre (angles de contenu : sectoriel, benefice,
 * partenaire) → pas d'override. Idempotent sur les valeurs déjà-enum.
 */
export function normalizeKeywordIntent(raw: string | null): SearchIntent | null {
  if (!raw) return null;
  const k = raw.trim().toLowerCase();
  const map: Record<string, SearchIntent> = {
    // déjà enum (identité)
    informational: "informational",
    commercial_investigation: "commercial_investigation",
    transactional: "transactional",
    navigational: "navigational",
    local: "local",
    voice_search: "voice_search",
    ai_overview: "ai_overview",
    featured_snippet: "featured_snippet",
    // vocabulaire FR/custom du seed `keywords`
    informationnel: "informational",
    transactionnel: "transactional",
    comparatif: "commercial_investigation",
    aeo: "ai_overview",
    // NON mappés (angles de contenu, pas des intents de recherche) :
    //   sectoriel, benefice, partenaire → null (aucun override)
  };
  return map[k] ?? null;
}

/**
 * Content-types qui produisent TOUJOURS un `<table>` récapitulatif (cf. configs
 * commercial_investigation : comparison + vs_comparator + alternative_to +
 * top_x_in_y). Seuls ceux-là peuvent recevoir l'intent `commercial_investigation`
 * sans risquer le hard-fail "table manquante" du validateur d'intent (qui
 * rétrograde l'article en tier_3_noindex_nofollow).
 */
const TABLE_CONTENT_TYPES: ReadonlySet<string> = new Set([
  "comparison",
  "vs_comparator",
  "alternative_to",
  "top_x_in_y",
]);

/**
 * Un intent cible est-il SÛR pour ce content-type, c.-à-d. son gate
 * `validateIntentAlignment` (hardFail → tier_3_noindex) sera-t-il satisfait par
 * le pipeline ? On n'autorise l'override QUE vers des intents garantis :
 *  - `informational` / `ai_overview` : gate = citations (≥3 / ≥2). TOUJOURS
 *    satisfait (appendSourcesSection injecte ≥4 liens d'autorité partout).
 *  - `commercial_investigation` : gate = `<table>`. Sûr UNIQUEMENT pour les
 *    content-types qui en produisent toujours un (TABLE_CONTENT_TYPES).
 * Les autres (transactional → CTA, local → JSON-LD geo, featured_snippet →
 * data-aeo tldr, voice_search → H1 question) ne sont PAS garantis selon le type
 * → on NE force PAS (on garde l'intent par défaut, indexable, plutôt que risquer
 * une rétrogradation noindex). Décision conservatrice = zéro régression SEO.
 */
function intentSafeForType(intent: SearchIntent, contentType: string): boolean {
  if (intent === "informational" || intent === "ai_overview") return true;
  if (intent === "commercial_investigation") return TABLE_CONTENT_TYPES.has(contentType);
  return false;
}

/**
 * Résout l'intent EFFECTIF d'un job en arbitrant entre l'intent du job
 * (choisi par la campagne / config globale) et l'intent natif du mot-clé.
 *
 * DEUX garde-fous cumulés (zéro régression) :
 *  1. `allowKeywordOverride` : l'intent du mot-clé ne prime QUE si la campagne
 *     n'a pas choisi de distribution d'intent (défaut "informational" hardcodé).
 *  2. `intentSafeForType` : on n'applique l'intent du mot-clé QUE si son gate
 *     d'alignement sera satisfait par ce content-type — sinon on garderait un
 *     article indexable qu'on rétrograderait en tier_3_noindex. Donc on ne force
 *     jamais un intent qui pourrait dégrader le SEO.
 *
 * Sûr aussi face aux données : `keywordIntent` null / hors-vocabulaire → ignoré.
 */
export function resolveEffectiveIntent(
  jobIntent: SearchIntent,
  keywordIntent: string | null,
  allowKeywordOverride: boolean,
  contentType: string,
): SearchIntent {
  if (!allowKeywordOverride) return jobIntent;
  const normalized = normalizeKeywordIntent(keywordIntent);
  if (!normalized) return jobIntent;
  if (normalized === jobIntent) return jobIntent;
  if (!intentSafeForType(normalized, contentType)) return jobIntent;
  return normalized;
}

/**
 * Normalisation FR : lowercase + strip accents + trim espaces.
 * Utilise `̀-ͯ` (combining diacritical marks) pour eviter
 * tout caractere invisible dans la regex source.
 */
function normalize(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
}

/**
 * Valide que le keyword (ou une forme normalisee) apparait dans le titre.
 * - Match exact normalise : ok.
 * - Sinon, si keyword >= 3 mots significatifs : ok si >= 60% des mots presents.
 *
 * Non-bloquant : retourne un boolean (warning seulement dans le worker).
 */
export function validateKeywordInTitle(title: string, keyword: string): boolean {
  const normTitle = normalize(title);
  const normKw = normalize(keyword);
  if (normTitle.includes(normKw)) return true;

  const kwWords = normKw.split(/\s+/).filter((w) => w.length > 2);
  if (kwWords.length < 3) return false;
  const matchCount = kwWords.filter((w) => normTitle.includes(w)).length;
  return matchCount >= Math.ceil(kwWords.length * 0.6);
}
